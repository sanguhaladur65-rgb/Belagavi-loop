# BelagaviLoop — Industrial Byproduct Marketplace

A zero-dependency web application for exchanging industrial byproducts across Belagavi's manufacturing zones (Udyambag, Machhe, Kakati, Honaga, Auto Nagar, and surrounding areas).

## Project Structure

- `index.html` — Semantic page structure, navigation, hero stats, category strip, material feed, and interactive modals
- `css/styles.css` — Responsive design system, card grid, modal layouts, and toast notifications
- `js/data.js` — Material categories, SVG category/card thumbnails, and seed Belagavi industrial listings
- `js/app.js` — Client-side state management (`localStorage`), search/zone/category filtering, sorting, wishlist, inquiry flow, and user account dashboard

## Running Locally

Open `index.html` directly in your browser, or serve the folder over HTTP:

```powershell
python -m http.server 4173
```

Then open `http://localhost:4173`.
