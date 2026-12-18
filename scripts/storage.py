import os
import pathlib

import boto3
from dotenv import load_dotenv

load_dotenv(pathlib.Path(__file__).resolve().parent.parent / ".env")


def enabled():
    return os.getenv("STORAGE", "local").strip().lower() == "r2"


def validate_environment():
    if os.getenv("APP_ENV", "development").strip().lower() == "production" and enabled():
        raise RuntimeError("Production startup is disabled while STORAGE=r2. Set APP_ENV=development for this prototype.")


validate_environment()


def client():
    return boto3.client(
        "s3",
        endpoint_url=os.environ["R2_ENDPOINT"],
        aws_access_key_id=os.environ["R2_KEY"],
        aws_secret_access_key=os.environ["R2_SECRET"],
        region_name="auto",
    )


def put_file(name, path):
    client().upload_file(str(path), os.environ["R2_BUCKET"], name)


def download_file(name, path):
    client().download_file(os.environ["R2_BUCKET"], name, str(path))


def get_object(name):
    return client().get_object(Bucket=os.environ["R2_BUCKET"], Key=name)
