# AWS S3 Cloud Photo Gallery

A complete serverless photo gallery using:

- HTML/CSS/JavaScript frontend
- Amazon S3 for photo storage
- AWS Lambda + API Gateway for the backend
- AWS SDK for JavaScript v3
- S3 presigned URLs for secure uploads/downloads
- S3 prefixes for albums

## Features

- Create albums
- Upload one or multiple photos
- View photos by album
- Delete photos
- Download photos
- Refresh gallery
- Responsive UI
- No AWS credentials exposed in the browser

## Project structure

```text
aws-photo-gallery/
├── frontend/
│   ├── index.html
│   ├── styles.css
│   └── app.js
├── backend/
│   ├── package.json
│   └── index.js
├── infrastructure/
│   └── s3-cors.json
└── README.md
```

## 1. Create the S3 bucket

Create an S3 bucket, for example:

`my-photo-gallery-UNIQUE-NAME`

Keep **Block Public Access enabled**. The application uses presigned URLs, so the bucket does not need to be public.

## 2. Configure S3 CORS

Apply `infrastructure/s3-cors.json` to your bucket.

AWS CLI example:

```bash
aws s3api put-bucket-cors \
  --bucket YOUR_BUCKET_NAME \
  --cors-configuration file://infrastructure/s3-cors.json
```

## 3. Deploy the Lambda backend

The Lambda function expects these environment variables:

```text
BUCKET_NAME=YOUR_BUCKET_NAME
ALLOWED_ORIGIN=http://localhost:5500
```

For production, change `ALLOWED_ORIGIN` to your deployed frontend URL.

Install dependencies:

```bash
cd backend
npm install
```

Create a deployment ZIP containing `index.js`, `package.json`, and `node_modules`.

The Lambda runtime should be:

- Node.js 20.x or newer supported Node.js runtime
- Architecture: x86_64 or arm64

Set the Lambda handler to:

```text
index.handler
```

## 4. IAM permissions

Give the Lambda execution role permission to access the S3 bucket.

Example policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:ListBucket"
      ],
      "Resource": "arn:aws:s3:::YOUR_BUCKET_NAME"
    },
    {
      "Effect": "Allow",
      "Action": [
        "s3:GetObject",
        "s3:PutObject",
        "s3:DeleteObject"
      ],
      "Resource": "arn:aws:s3:::YOUR_BUCKET_NAME/*"
    }
  ]
}
```

## 5. Create API Gateway

Create an HTTP API and integrate it with the Lambda function.

The frontend expects these endpoints:

```text
GET    /albums
POST   /albums
GET    /photos?album=AlbumName
POST   /upload-url
GET    /download-url?key=...
DELETE /photos?key=...
```

Set the API URL in:

```text
frontend/app.js
```

Change:

```javascript
const API_BASE_URL = "YOUR_API_GATEWAY_URL";
```

to your API Gateway URL.

## 6. Run the frontend locally

From the `frontend` directory:

```bash
python -m http.server 5500
```

Then open:

```text
http://localhost:5500
```

Do not open `index.html` directly with `file://`, because browser CORS behavior is different.

## 7. Production deployment

You can host the frontend using:

- AWS Amplify
- S3 static website hosting + CloudFront
- Any static hosting provider

When deployed, update the Lambda `ALLOWED_ORIGIN` environment variable to the exact frontend origin.

## Security notes

This starter project intentionally does not put AWS access keys in the frontend.

Uploads and downloads use short-lived presigned URLs.

For a real multi-user application, add Amazon Cognito authentication and include the authenticated user's ID in every S3 key. Also validate file type/size server-side and consider image malware scanning before making files available to users.
