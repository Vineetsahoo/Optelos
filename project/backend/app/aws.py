"""Reaching a customer's AWS account: the role they create, and the STS call that proves it works.
The server's own AWS credentials come from the environment (the SDK's usual chain) and are never stored by the app."""
import os
import re

import boto3
from botocore.config import Config

ROLE_ARN_RE = re.compile(r"^arn:aws:iam::\d{12}:role/[\w+=,.@/-]{1,512}$")


def principal_arn() -> str | None:
    """The identity customers trust. Not a secret; unset means this server cannot call AWS."""
    return os.getenv("OPTELOS_AWS_PRINCIPAL_ARN") or None


def sts_client():
    return boto3.client("sts", region_name=os.getenv("AWS_REGION", "us-east-1"),
                        config=Config(connect_timeout=5, read_timeout=10, retries={"max_attempts": 2}))


def role_template(principal: str, external_id: str) -> str:
    """A CloudFormation template for a read-only role. Every action is a Describe, Get or List call."""
    return f"""AWSTemplateFormatVersion: "2010-09-09"
Description: Read-only role for Optelos. Nothing in it can change or delete a resource.
Resources:
  OptelosReadOnly:
    Type: AWS::IAM::Role
    Properties:
      RoleName: OptelosReadOnly
      MaxSessionDuration: 3600
      AssumeRolePolicyDocument:
        Version: "2012-10-17"
        Statement:
          - Effect: Allow
            Principal:
              AWS: "{principal}"
            Action: sts:AssumeRole
            Condition:
              StringEquals:
                sts:ExternalId: "{external_id}"
      Policies:
        - PolicyName: OptelosReadOnly
          PolicyDocument:
            Version: "2012-10-17"
            Statement:
              - Effect: Allow
                Action:
                  - ec2:DescribeInstances
                  - ec2:DescribeVolumes
                  - ec2:DescribeSnapshots
                  - rds:DescribeDBInstances
                  - cloudwatch:GetMetricData
                  - cloudwatch:ListMetrics
                  - ce:GetCostAndUsage
                  - compute-optimizer:GetEC2InstanceRecommendations
                  - compute-optimizer:GetEBSVolumeRecommendations
                  - tag:GetResources
                Resource: "*"
Outputs:
  RoleArn:
    Value: !GetAtt OptelosReadOnly.Arn
"""
