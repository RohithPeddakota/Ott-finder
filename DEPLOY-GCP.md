# Deploy StreamScout on Google Cloud (Cloud Run API) and Firebase Hosting (site)

Replace `YOUR_PROJECT_ID` with the new project's id. Region: `asia-south1` (Mumbai).
Never paste API keys into this file, the repo or chat.

## 0. One-time setup
1. Create a new project at https://console.cloud.google.com/projectcreate and turn on billing for it.
2. Install the Google Cloud CLI and Firebase CLI (`npm i -g firebase-tools`), then run `gcloud auth login` and `firebase login`.
3. `gcloud config set project YOUR_PROJECT_ID`
4. `gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com`

## 1. API on Cloud Run
Store each key as a secret (run once per key; you are prompted to paste the value, nothing is saved in shell history):
```
for K in TMDB_API_KEY OMDB_API_KEY WATCHMODE_API_KEY MOTN_API_KEY; do
  printf "Value for $K: "; read -rs V; echo
  printf %s "$V" | gcloud secrets create $K --data-file=-
done
PROJECT_NUMBER=$(gcloud projects describe YOUR_PROJECT_ID --format='value(projectNumber)')
for K in TMDB_API_KEY OMDB_API_KEY WATCHMODE_API_KEY MOTN_API_KEY; do
  gcloud secrets add-iam-policy-binding $K \
    --member=serviceAccount:$PROJECT_NUMBER-compute@developer.gserviceaccount.com \
    --role=roles/secretmanager.secretAccessor
done
```
Deploy from the `backend/` folder:
```
cd backend
gcloud run deploy ott-finder-api --source . --region asia-south1 --allow-unauthenticated \
  --set-secrets TMDB_API_KEY=TMDB_API_KEY:latest,OMDB_API_KEY=OMDB_API_KEY:latest,WATCHMODE_API_KEY=WATCHMODE_API_KEY:latest,MOTN_API_KEY=MOTN_API_KEY:latest \
  --set-env-vars DEFAULT_REGION=IN,CORS_ORIGINS=http://localhost:5173
```
Note the service URL it prints (https://ott-finder-api-XXXX.asia-south1.run.app). Check `<URL>/api/health`.

## 2. Site on Firebase Hosting
```
cd streamscout-web
firebase projects:addfirebase YOUR_PROJECT_ID     # skip if already a Firebase project
firebase use YOUR_PROJECT_ID
VITE_API_BASE=https://ott-finder-api-XXXX.asia-south1.run.app/api npm run build
firebase deploy --only hosting
```
Note the Hosting URL (https://YOUR_PROJECT_ID.web.app).

## 3. Connect the two
- Allow the site to call the API: update CORS with every site address, comma separated:
  `gcloud run services update ott-finder-api --region asia-south1 --update-env-vars "^@^CORS_ORIGINS=https://YOUR_PROJECT_ID.web.app,https://YOUR_PROJECT_ID.firebaseapp.com"`
- Supabase dashboard > Authentication > URL Configuration: add the Hosting URL as Site URL / redirect URL.
- Custom domain: Firebase console > Hosting > Add custom domain, then add that domain to CORS and Supabase too.

## Option B: everything on Google Cloud (site on Cloud Run too, no Firebase)
Do step 0 and step 1 above first. Then, from `streamscout-web/`:
```
gcloud artifacts repositories create streamscout --repository-format=docker --location=asia-south1
gcloud builds submit --config cloudbuild.yaml \
  --substitutions _API_BASE=https://ott-finder-api-XXXX.asia-south1.run.app/api,_IMAGE=asia-south1-docker.pkg.dev/YOUR_PROJECT_ID/streamscout/web .
gcloud run deploy streamscout-web --image asia-south1-docker.pkg.dev/YOUR_PROJECT_ID/streamscout/web \
  --region asia-south1 --allow-unauthenticated
```
Use the printed `streamscout-web` address in step 3 (CORS and Supabase). A custom domain can be mapped in Cloud Run > Manage custom domains.
