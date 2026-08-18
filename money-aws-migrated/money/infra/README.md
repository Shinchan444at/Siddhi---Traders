# AWS deployment

CloudFormation template creates the core DynamoDB, S3 and Cognito resources.

For a simple deployment, run the Node app on an EC2 instance, ECS/Fargate, or
AWS App Runner with the IAM permissions described in `README_AWS.md`.

Recommended production path:

Route 53 -> CloudFront/ALB -> Node.js server
                         -> DynamoDB
                         -> S3
                         -> Cognito

Use an S3 bucket with CloudFront for the image domain and set
`S3_PUBLIC_BASE_URL` to the CloudFront hostname.
