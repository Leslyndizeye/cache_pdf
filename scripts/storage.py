import os, boto3
from dotenv import load_dotenv

load_dotenv()

def backup(name, data):
    if os.getenv("STORAGE") != "r2":
        return
    r2 = boto3.client("s3", endpoint_url=os.environ["R2_ENDPOINT"],
                      aws_access_key_id=os.environ["R2_KEY"],
                      aws_secret_access_key=os.environ["R2_SECRET"],
                      region_name="auto")
    r2.put_object(Bucket=os.environ["R2_BUCKET"], Key=name, Body=data)
