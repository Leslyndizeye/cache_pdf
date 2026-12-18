"""Safe converter checks using generated, in-memory fake files only."""

import io
import shutil
import unittest
import zipfile

from converter import ConversionRefused, MAX_INPUT_BYTES, convert_to_pdf, detect_type


def fake_office(extension: str) -> bytes:
    package = io.BytesIO()
    names = {
        ".docx": {
            "[Content_Types].xml": b'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
            "word/document.xml": b'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Fake test</w:t></w:r></w:p></w:body></w:document>',
        },
        ".xlsx": {
            "[Content_Types].xml": b'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
            "xl/workbook.xml": b'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets/></workbook>',
        },
        ".pptx": {
            "[Content_Types].xml": b'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>',
            "ppt/presentation.xml": b'<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldIdLst/></p:presentation>',
        },
    }[extension]
    with zipfile.ZipFile(package, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, content in names.items():
            archive.writestr(name, content)
    return package.getvalue()


class ConverterFakeFileTests(unittest.TestCase):
    def test_office_signatures(self):
        for extension, expected in ((".docx", "docx"), (".xlsx", "xlsx"), (".pptx", "pptx")):
            with self.subTest(extension=extension):
                self.assertEqual(detect_type(fake_office(extension), extension), expected)

    def test_png_signature(self):
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("Pillow is not installed")
        image = Image.new("RGB", (4, 4), "white")
        data = io.BytesIO()
        image.save(data, format="PNG")
        self.assertEqual(detect_type(data.getvalue(), ".png"), "png")

    def test_fake_png_converts(self):
        try:
            from PIL import Image
        except ImportError:
            self.skipTest("Pillow is not installed")
        image = Image.new("RGB", (4, 4), "white")
        source = io.BytesIO()
        image.save(source, format="PNG")
        pdf, _kind = convert_to_pdf(source.getvalue(), "fake.png")
        self.assertTrue(pdf.startswith(b"%PDF-"))

    def test_macro_extension_is_refused(self):
        with self.assertRaisesRegex(ConversionRefused, "macros"):
            convert_to_pdf(b"fake macro file", "fake.docm")

    def test_over_50mb_is_refused(self):
        with self.assertRaisesRegex(ConversionRefused, "50 MB"):
            convert_to_pdf(b"x" * (MAX_INPUT_BYTES + 1), "large.txt")

    @unittest.skipUnless(shutil.which("soffice") or shutil.which("soffice.exe"), "LibreOffice/soffice is not installed")
    def test_fake_office_documents_convert(self):
        for extension in (".docx", ".xlsx", ".pptx"):
            with self.subTest(extension=extension):
                pdf, _kind = convert_to_pdf(fake_office(extension), "fake" + extension)
                self.assertTrue(pdf.startswith(b"%PDF-"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
