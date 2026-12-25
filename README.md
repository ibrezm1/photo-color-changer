# ChromaDress — Realistic Dress & Photo Color Changer

A client-side, zero-dependency JavaScript web app for realistically changing the color of a dress or outfit in any photo while preserving fabric folds, shadows, texture, and specular highlights. Designed to host directly on **GitHub Pages** (`username.github.io`).

## Features
- **Perceptual OKLab Recoloring**: Preserves proportional shadows, folds, and specular highlights with sRGB gamut-safe chroma mapping so fabrics look natural rather than flat or painted-on.
- **Smart Eyedropper & Tolerance Controls**: Click anywhere on the dress to sample its color, then fine-tune Hue, Saturation, Shadow/Lightness, and Edge Softness ranges.
- **Paint & Protect Brush Masks**: Optionally isolate the dress or protect skin, hair, and background elements from color bleed.
- **Multi-Item Editing**: Use **Apply & Next Color** to commit a change and recolor another item (such as a sash, jacket, or shoes).
- **Before / After Comparison**: Interactive split-screen slider and **Hold Original** button.
- **100% Private & Client-Side**: Photos never leave your browser.

## Hosting on GitHub Pages (`github.io`)

1. Create a new repository on GitHub (for example, `photo-color-changer`, or `username.github.io` for a root user site).
2. Push all files in this directory to the `main` branch:
   ```bash
   git init
   git add .
   git commit -m "Initial ChromaDress app"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```
3. In your GitHub repository, open **Settings → Pages**.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**, select **`main`** and **`/ (root)`**, and click **Save**.
5. After ~1 minute, your app will be live at `https://<your-username>.github.io/<your-repo>/` (or `https://<your-username>.github.io/`).

## Local Preview
Open `index.html` directly or serve with any static server:
```bash
python3 -m http.server 8080
```
Then visit `http://localhost:8080`.
