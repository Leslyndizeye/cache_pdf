"""Private, local-only file to PDF conversion helpers."""

import io
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import zipfile

try:
    from PIL import Image, ImageSequence
except ImportError:
    Image = None
    ImageSequence = None

MAX_INPUT_BYTES = 50 * 1024 * 1024
MAX_OUTPUT_PAGES = 200
OFFICE_EXTENSIONS = {".doc", ".docx", ".odt", ".rtf", ".txt", ".xls", ".xlsx", ".ppt", ".pptx"}
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".tif", ".tiff", ".webp"}
MACRO_EXTENSIONS = {".docm", ".xlsm", ".pptm", ".dotm"}
ALLOWED_EXTENSIONS = OFFICE_EXTENSIONS | IMAGE_EXTENSIONS


class ConversionRefused(ValueError):
    pass


def safe_upload_name(filename: str | None) -> str:
    # Treat both slash styles as separators, then only retain the final display name.
    leaf = (filename or "upload").replace("\\", "/").split("/")[-1]
    leaf = re.sub(r"[\x00-\x1f\x7f]", "", leaf).strip().strip(".")
    return leaf[:200] or "upload"


def _zip_entries(data: bytes) -> tuple[set[str], dict[str, bytes]]:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            infos = archive.infolist()
            if sum(item.file_size for item in infos) > 100 * 1024 * 1024:
                raise ConversionRefused("This file expands beyond the safe conversion limit.")
            names = {item.filename for item in infos}
            content: dict[str, bytes] = {}
            for target in ("[Content_Types].xml", "mimetype", "word/document.xml", "xl/workbook.xml", "ppt/presentation.xml"):
                if target in names:
                    content[target] = archive.read(target)
            for info in infos:
                if info.filename.endswith(".rels") and info.file_size <= 2 * 1024 * 1024:
                    rels = archive.read(info.filename)
                    rels_lower = rels.lower()
                    if b'targetmode="external"' in rels_lower or b"targetmode='external'" in rels_lower:
                        raise ConversionRefused("This file contains an external link. Remove external links, then try again.")
            return names, content
    except zipfile.BadZipFile:
        raise ConversionRefused("The file contents do not match a supported document format.")


def detect_type(data: bytes, extension: str) -> str:
    if extension in MACRO_EXTENSIONS:
        raise ConversionRefused("This file has macros and cannot be converted. Save it as a normal Office file first.")
    if extension not in ALLOWED_EXTENSIONS:
        raise ConversionRefused("This file type is not supported for conversion.")

    if data.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
        try:
            import olefile
        except ImportError as error:
            raise RuntimeError("Install olefile to inspect legacy Office files safely.") from error
        try:
            ole = olefile.OleFileIO(io.BytesIO(data))
            streams = {"/".join(parts).casefold() for parts in ole.listdir(streams=True, storages=False)}
            if "encryptedpackage" in streams:
                raise ConversionRefused("This file is password protected. Remove the password and try again.")
            actual = next((kind for marker, kind in (("worddocument", ".doc"), ("workbook", ".xls"), ("book", ".xls"), ("powerpoint document", ".ppt")) if any(path.endswith(marker) for path in streams)), None)
            if actual:
                if extension != actual:
                    raise ConversionRefused("The file extension does not match its actual document type.")
                return actual[1:]
        except ConversionRefused:
            raise
        except Exception:
            pass
        raise ConversionRefused("This Office file is damaged, encrypted, or not a supported document.")

    if data.startswith(b"PK\x03\x04"):
        names, entries = _zip_entries(data)
        types = entries.get("[Content_Types].xml", b"").lower()
        if b"macroenabled" in types or any(name.casefold().endswith("vbaproject.bin") for name in names):
            raise ConversionRefused("This file has macros and cannot be converted. Save it as a normal Office file first.")
        if extension == ".docx" and "word/document.xml" in names:
            actual = "docx"
        elif extension == ".xlsx" and "xl/workbook.xml" in names:
            actual = "xlsx"
        elif extension == ".pptx" and "ppt/presentation.xml" in names:
            actual = "pptx"
        elif extension == ".odt" and entries.get("mimetype", b"").startswith(b"application/vnd.oasis.opendocument.text"):
            actual = "odt"
        elif extension == ".odt":
            raise ConversionRefused("This is not a valid OpenDocument text file.")
        else:
            raise ConversionRefused("The file extension does not match its actual document type.")
        if extension != f".{actual}":
            raise ConversionRefused("The file extension does not match its actual document type.")
        return actual

    if data.startswith(b"{\\rtf") and extension == ".rtf":
        return "rtf"

    image_formats = {".jpg": "JPEG", ".jpeg": "JPEG", ".png": "PNG", ".tif": "TIFF", ".tiff": "TIFF", ".webp": "WEBP"}
    if extension in IMAGE_EXTENSIONS:
        if Image is None:
            raise RuntimeError("Install Pillow to convert image files.")
        try:
            with Image.open(io.BytesIO(data)) as image:
                if image.width * image.height > 80_000_000:
                    raise ConversionRefused("This image is too large to convert safely.")
                actual_format = image.format
                image.verify()
            if actual_format != image_formats[extension]:
                raise ConversionRefused("The file extension does not match the actual image type.")
            return actual_format.lower()
        except ConversionRefused:
            raise
        except Exception:
            raise ConversionRefused("This image is damaged or cannot be read.")

    if extension == ".txt":
        try:
            text = data.decode("utf-8-sig") if not data.startswith((b"\xff\xfe", b"\xfe\xff")) else data.decode("utf-16")
        except UnicodeDecodeError:
            raise ConversionRefused("This text file is not valid UTF-8 or UTF-16 text.")
        if "\x00" in text:
            raise ConversionRefused("This file is not plain text.")
        return "txt"

    raise ConversionRefused("The file contents do not match a supported document format.")


def _image_pdf(data: bytes) -> bytes:
    if Image is None or ImageSequence is None:
        raise RuntimeError("Install Pillow to convert image files.")
    try:
        with Image.open(io.BytesIO(data)) as source:
            if getattr(source, "n_frames", 1) > MAX_OUTPUT_PAGES:
                raise ConversionRefused("The result would have more than 200 pages.")
            if source.width * source.height > 80_000_000:
                raise ConversionRefused("This image is too large to convert safely.")
            pages = []
            for frame in ImageSequence.Iterator(source):
                page = frame.convert("RGB")
                pages.append(page.copy())
            if not pages:
                raise ConversionRefused("The image file is empty.")
            output = io.BytesIO()
            pages[0].save(output, format="PDF", save_all=True, append_images=pages[1:], resolution=150)
            for page in pages:
                page.close()
            return output.getvalue()
    except ConversionRefused:
        raise
    except Exception:
        raise ConversionRefused("This image could not be converted. Check that it is a valid image file.")


def _office_pdf(data: bytes, extension: str) -> bytes:
    soffice = os.environ.get("SOFFICE_PATH") or shutil.which("soffice") or shutil.which("soffice.exe")
    if not soffice:
        raise RuntimeError("LibreOffice is not installed or soffice is not on PATH.")

    with tempfile.TemporaryDirectory(prefix="finder-convert-") as temp_name:
        temp = pathlib.Path(temp_name)
        source_dir = temp / "source"
        output_dir = temp / "output"
        profile_dir = temp / "profile"
        source_dir.mkdir()
        output_dir.mkdir()
        source = source_dir / f"source{extension}"
        source.write_bytes(data)
        profile = profile_dir.resolve().as_uri()
        command = [soffice, "--headless", "--nodefault", "--nolockcheck", "--nologo", "--nofirststartwizard",
                   f"-env:UserInstallation={profile}", "--convert-to", "pdf", "--outdir", str(output_dir), str(source)]
        env = {key: value for key, value in os.environ.items() if key.upper() not in {"http_proxy", "https_proxy", "all_proxy"}}
        env["HOME"] = str(temp)
        env["USERPROFILE"] = str(temp)
        env["SAL_DISABLE_OPENCL"] = "1"
        try:
            result = subprocess.run(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                    timeout=60, check=False, env=env, shell=False,
                                    creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        except subprocess.TimeoutExpired:
            raise ConversionRefused("Conversion took too long. Check that the file opens correctly, then try again.")
        output = output_dir / "source.pdf"
        if result.returncode != 0 or not output.is_file():
            message = (result.stderr or result.stdout).decode("utf-8", "replace").lower()
            if any(word in message for word in ("password", "encrypted", "protected")):
                raise ConversionRefused("This file is password protected. Remove the password and try again.")
            raise ConversionRefused("LibreOffice could not read this file. Check that it opens correctly, then try again.")
        return output.read_bytes()


def convert_to_pdf(data: bytes, filename: str) -> tuple[bytes, str]:
    name = safe_upload_name(filename)
    extension = pathlib.Path(name).suffix.lower()
    if not data:
        raise ConversionRefused("This file is empty.")
    if len(data) > MAX_INPUT_BYTES:
        raise ConversionRefused("This file is larger than the 50 MB limit.")
    kind = detect_type(data, extension)
    result = _image_pdf(data) if extension in IMAGE_EXTENSIONS else _office_pdf(data, extension)
    try:
        from pypdf import PdfReader
    except ImportError as error:
        raise RuntimeError("Install pypdf to validate converted PDF files.") from error
    try:
        reader = PdfReader(io.BytesIO(result), strict=True)
        if reader.is_encrypted:
            raise ConversionRefused("The converted file is password protected and cannot be opened.")
        if len(reader.pages) > MAX_OUTPUT_PAGES:
            raise ConversionRefused("The result has more than 200 pages.")
        if not reader.pages:
            raise ConversionRefused("The conversion did not produce any pages.")
    except ConversionRefused:
        raise
    except Exception:
        raise ConversionRefused("The converted output is not a readable PDF.")
    return result, kind
