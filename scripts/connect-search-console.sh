#!/usr/bin/env bash
# Run in Google Cloud Shell with a project you administer.
set -euo pipefail
gcloud projects list --format='table(projectId,name)'
read -rp 'Paste the project ID from the first column: ' project
[[ "$project" =~ ^[a-z][a-z0-9-]+$ ]] || exit 1
number=$(gcloud projects describe "$project" --format='value(projectNumber)')
[[ "$number" =~ ^[0-9]+$ ]]
echo "Selected project: $project ($number)"
read -rp 'Enable Search Console and create a dedicated keyless identity here? Type yes: ' answer
[[ "$answer" == yes ]]
gcloud services enable searchconsole.googleapis.com iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com --project="$project"
suffix=$(date +%s)
sa=scp-growth-$suffix
email="$sa@$project.iam.gserviceaccount.com"
pool=scp-growth-$suffix
provider=github
gcloud iam service-accounts create "$sa" --display-name='SecurityCertPrep Search Console reader' --project="$project"
gcloud iam workload-identity-pools create "$pool" --location=global --project="$project" --display-name='SecurityCertPrep growth'
condition="assertion.repository_id=='1458570395' && assertion.repository_owner_id=='258609532' && assertion.ref=='refs/heads/main' && assertion.workflow_ref=='jaspreetsingh0792/cism-arcade/.github/workflows/agent-growth.yml@refs/heads/main' && assertion.event_name in ['schedule','workflow_dispatch']"
gcloud iam workload-identity-pools providers create-oidc "$provider" --project="$project" --location=global --workload-identity-pool="$pool" --issuer-uri=https://token.actions.githubusercontent.com --attribute-mapping='google.subject=assertion.sub,attribute.repository_id=assertion.repository_id' --attribute-condition="$condition"
path="projects/$number/locations/global/workloadIdentityPools/$pool"
gcloud iam service-accounts add-iam-policy-binding "$email" --project="$project" --role=roles/iam.workloadIdentityUser --member="principalSet://iam.googleapis.com/$path/attribute.repository_id/1458570395" --condition=None >/dev/null
echo "Add as Restricted user in Search Console: $email"
echo "Provider: $path/providers/$provider"
