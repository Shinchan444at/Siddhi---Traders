#!/usr/bin/env bash
set -euo pipefail
STACK="${STACK_NAME:-siddhi-traders}"
REGION="${AWS_REGION:-ap-south-1}"

aws cloudformation deploy \
  --template-file infra/template.yaml \
  --stack-name "$STACK" \
  --region "$REGION" \
  --capabilities CAPABILITY_NAMED_IAM

aws cloudformation describe-stacks \
  --stack-name "$STACK" \
  --region "$REGION" \
  --query 'Stacks[0].Outputs' \
  --output table

echo "Next: create .env from .env.example, attach infra/iam-policy.json to the server IAM role, then npm ci && npm start."
