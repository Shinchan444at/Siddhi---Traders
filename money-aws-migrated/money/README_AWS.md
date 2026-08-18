# Siddhi Traders — AWS migration

This build removes the Firebase deployment/configuration and moves persistence
to AWS services while keeping the supplied visual frontend unchanged (HTML,
CSS, images and page layout are preserved).

## AWS architecture

- **Node.js + Express**: API + static website server
- **DynamoDB**: products, categories, brands, settings, activity, stockHistory
- **S3**: product/category/brand/store images
- **Cognito**: admin email/password authentication
- **CloudFront (recommended)**: CDN for the website/API and S3 assets
- **Route 53 + ACM (recommended)**: custom domain + HTTPS

## Deploy

1. Install Node.js 20+.
2. Run `npm install`.
3. Deploy `infra/template.yaml` with CloudFormation.
4. Copy the stack outputs into `.env` (see `.env.example`).
5. Create an admin user in the Cognito User Pool and set a password.
6. Ensure the server's IAM role can:
   - `dynamodb:GetItem`, `PutItem`, `UpdateItem`, `Scan`
   - `s3:PutObject`, `s3:DeleteObject`
   - `cognito-idp:InitiateAuth`
7. Run `npm start`.

For production, put the Node server behind an AWS Application Load
Balancer/CloudFront and use HTTPS.

## Important data migration note

The old Firebase project data cannot be copied automatically without access to
that Firebase project. `scripts/import-json.js` is included for importing
exported JSON into DynamoDB.

The frontend's existing repository contracts were retained, but their
implementation now calls `/api/*`; there are no Firebase SDK imports.

## Performance / SEO

- gzip/brotli-capable compression middleware
- security headers via Helmet
- browser/CDN caching for public catalog data
- long-lived immutable caching for S3 images
- runtime SEO metadata injection without changing supplied HTML source
- robots.txt + sitemap.xml
- one API service layer and one polling subscription per page consumer
- image resize/compression on upload
