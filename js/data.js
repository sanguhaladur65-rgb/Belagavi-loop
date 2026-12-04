// Seed categories, verified category-matched Unsplash photos, SVG data-URI fallback, and Belagavi listings

window.BELAGAVI_DATA = (() => {
  const categories = [
    {
      name: "Foundry & Metal",
      code: "METAL",
      bg: "#eef2f7",
      fg: "#1e3a5f",
      iconSvg: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>`
    },
    {
      name: "Foundry Sand",
      code: "SAND",
      bg: "#fdf3e7",
      fg: "#9a5b13",
      iconSvg: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 19h18"/><path d="M5 19l5-10 4 6 3-4 2 8"/></svg>`
    },
    {
      name: "Wood Waste",
      code: "WOOD",
      bg: "#f2efe9",
      fg: "#6b4423",
      iconSvg: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="5" rx="1"/><rect x="3" y="14" width="18" height="5" rx="1"/><line x1="7" y1="10" x2="7" y2="14"/><line x1="17" y1="10" x2="17" y2="14"/></svg>`
    },
    {
      name: "Plastic & Packaging",
      code: "PLASTIC",
      bg: "#e9f6f8",
      fg: "#0d6a7a",
      iconSvg: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M7 19l-3-5 3-5"/><path d="M17 5l3 5-3 5"/><path d="M14 4l-4 16"/></svg>`
    },
    {
      name: "Agro Waste",
      code: "AGRO",
      bg: "#edf7ed",
      fg: "#1f6f3b",
      iconSvg: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 21V9"/><path d="M12 13c-4.5 0-7-3-7-7 4 0 7 2.5 7 7z"/><path d="M12 11c4.5 0 7-3 7-7-4 0-7 2.5-7 7z"/></svg>`
    },
    {
      name: "Other Byproducts",
      code: "OTHER",
      bg: "#f3eef8",
      fg: "#563280",
      iconSvg: `<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M8 12h8"/><path d="M12 8v8"/></svg>`
    }
  ];

  const PHOTOS = {
    metalCutting: "https://images.unsplash.com/photo-1563083165-32e6c6918e49?auto=format&fit=crop&w=800&q=80",
    metalWelding: "https://images.unsplash.com/photo-1647586028042-1de4d4a935e6?auto=format&fit=crop&w=800&q=80",
    metalFab: "https://images.unsplash.com/photo-1648815546030-6a5792d4fa38?auto=format&fit=crop&w=800&q=80",
    aluminiumPlant: "https://images.unsplash.com/photo-1671404910386-8c2a9ae40efd?auto=format&fit=crop&w=800&q=80",
    sandPile: "https://images.unsplash.com/photo-1620920015693-980524203ad5?auto=format&fit=crop&w=800&q=80",
    sandConveyor: "https://images.unsplash.com/photo-1785791516517-aae4ca2fcfcb?auto=format&fit=crop&w=800&q=80",
    quarryAggregate: "https://images.unsplash.com/photo-1697207457766-599f094d55e6?auto=format&fit=crop&w=800&q=80",
    woodPallets: "https://images.unsplash.com/photo-1774873396087-a8fcd266e20a?auto=format&fit=crop&w=800&q=80",
    woodPlanks: "https://images.unsplash.com/photo-1778830355855-58ffa19781e1?auto=format&fit=crop&w=800&q=80",
    woodGrain: "https://images.unsplash.com/photo-1546484396-fb3fc6f95f98?auto=format&fit=crop&w=800&q=80",
    sawdust: "https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=800&q=80",
    timberLogs: "https://images.unsplash.com/photo-1570026990290-e81cb2984ee2?auto=format&fit=crop&w=800&q=80",
    plasticWaste: "https://images.unsplash.com/photo-1531326537431-6197cac3795b?auto=format&fit=crop&w=800&q=80",
    industrialDrums: "https://images.unsplash.com/photo-1790655570706-fd0b13a315f1?auto=format&fit=crop&w=800&q=80",
    warehouseBarrels: "https://images.unsplash.com/photo-1559051368-c4c714c253dc?auto=format&fit=crop&w=800&q=80",
    agroHay: "https://images.unsplash.com/photo-1597744674671-f4fd534502d4?auto=format&fit=crop&w=800&q=80",
    agroStraw: "https://images.unsplash.com/photo-1738965662183-92c467c9422f?auto=format&fit=crop&w=800&q=80"
  };

  const initialListings = [
    {
      id: 1,
      title: "Clean Iron Scrap",
      price: "₹ 25,000 / tonne",
      numericPrice: 25000,
      meta: "5 TONNES • MIXED GRADE",
      category: "Foundry & Metal",
      location: "Udyambag",
      date: "TODAY",
      createdAt: 1733210000,
      featured: true,
      status: "approved",
      seller: "Belagavi Precision Foundries",
      images: [PHOTOS.metalFab, PHOTOS.metalWelding, PHOTOS.metalCutting],
      description: "Clean cast iron runner and riser scrap generated from daily induction furnace pours. Stored under shed, low rust, ready for crane or forklift loading."
    },
    {
      id: 2,
      title: "Reusable Foundry Sand",
      price: "Contact Seller",
      numericPrice: null,
      meta: "12 TONNES • DRY MATERIAL",
      category: "Foundry Sand",
      location: "Machhe",
      date: "TODAY",
      createdAt: 1733200000,
      featured: true,
      status: "approved",
      seller: "Machhe Castings & Alloys",
      images: [PHOTOS.sandPile, PHOTOS.sandConveyor, PHOTOS.quarryAggregate],
      description: "Reclaimed green sand and silica-rich molding sand suitable for brick making, paver blocks, or construction backfill. Dry bulk pickup available."
    },
    {
      id: 3,
      title: "Iron Borings / Turnings",
      price: "₹ 18,000 / tonne",
      numericPrice: 18000,
      meta: "2 TONNES • MACHINING SCRAP",
      category: "Foundry & Metal",
      location: "Kakati",
      date: "TODAY",
      createdAt: 1733190000,
      featured: false,
      status: "approved",
      seller: "Kakati CNC Works",
      images: [PHOTOS.metalCutting, PHOTOS.metalWelding],
      description: "Consistent grey iron CNC turning chips packed in 200 kg steel drums. Minimal coolant residue, weekly recurring supply available."
    },
    {
      id: 4,
      title: "Wooden Packaging Pallets",
      price: "₹ 150 / piece",
      numericPrice: 150,
      meta: "100 PIECES • REUSABLE",
      category: "Wood Waste",
      location: "Udyambag",
      date: "YESTERDAY",
      createdAt: 1733120000,
      featured: false,
      status: "approved",
      seller: "Sahyadri Hydraulics Ltd.",
      image: PHOTOS.woodPallets,
      images: [PHOTOS.woodPallets, PHOTOS.woodPlanks, PHOTOS.woodGrain],
      description: "Standard 4-way entry pinewood export pallets (1200 x 1000 mm). Structurally intact for warehouse reuse or biomass chipping."
    },
    {
      id: 5,
      title: "Sorted Plastic Packaging",
      price: "Contact Seller",
      numericPrice: null,
      meta: "800 KG • SORTED",
      category: "Plastic & Packaging",
      location: "Honaga",
      date: "YESTERDAY",
      createdAt: 1733110000,
      featured: false,
      status: "approved",
      seller: "Honaga Polymer Packagings",
      images: [PHOTOS.plasticWaste, PHOTOS.industrialDrums],
      description: "Clean LDPE stretch wrap and HDPE strapping trimmings separated from floor waste. Baled in ~40 kg bundles for recyclers."
    },
    {
      id: 6,
      title: "Agro-processing Residue",
      price: "Contact Seller",
      numericPrice: null,
      meta: "3 TONNES • SUBJECT TO INSPECTION",
      category: "Agro Waste",
      location: "Other Belagavi",
      date: "2 DAYS AGO",
      createdAt: 1733030000,
      featured: false,
      status: "approved",
      seller: "Malaprabha Agro Mills",
      images: [PHOTOS.agroHay, PHOTOS.agroStraw],
      description: "Dry husk and fibrous agro-processing byproduct suitable for boiler fuel briquetting or composting units. Inspection welcome on weekdays."
    },
    {
      id: 7,
      title: "Reusable Metal Offcuts",
      price: "₹ 22,000 / tonne",
      numericPrice: 22000,
      meta: "1.5 TONNES • STEEL OFFCUTS",
      category: "Foundry & Metal",
      location: "Machhe",
      date: "3 DAYS AGO",
      createdAt: 1732940000,
      featured: false,
      status: "approved",
      seller: "Venu Engineering Works",
      images: [PHOTOS.metalWelding, PHOTOS.metalCutting, PHOTOS.metalFab],
      description: "Mild steel sheet and plate laser-cutting skeletons (4 mm to 10 mm thickness). Clean, oil-free offcuts ideal for small fabrication."
    }
  ];

  // Additional realistic Belagavi batches loaded via "Load More Materials"
  const extraListings = [
    {
      id: 8,
      title: "Aluminium Swarf & Shavings",
      price: "₹ 1,15,000 / tonne",
      numericPrice: 115000,
      meta: "600 KG • DRY 6061 GRADE",
      category: "Foundry & Metal",
      location: "Auto Nagar",
      date: "3 DAYS AGO",
      createdAt: 1732900000,
      featured: false,
      status: "approved",
      seller: "Auto Nagar Die-Cast Unit",
      images: [PHOTOS.aluminiumPlant, PHOTOS.metalCutting],
      description: "Segregated 6061 aluminium milling swarf stored in sealed jumbo bags. Zero ferrous contamination."
    },
    {
      id: 9,
      title: "Pine Sawdust & Wood Shavings",
      price: "₹ 3,200 / tonne",
      numericPrice: 3200,
      meta: "4 TONNES • BAGGED DRY",
      category: "Wood Waste",
      location: "Kakati",
      date: "4 DAYS AGO",
      createdAt: 1732820000,
      featured: false,
      status: "approved",
      seller: "Belgaum Crate & Timber Co.",
      image: PHOTOS.sawdust,
      images: [PHOTOS.sawdust, PHOTOS.woodGrain, PHOTOS.timberLogs],
      description: "Dry kiln-seasoned sawdust and planer shavings packed in 30 kg PP sacks. Ideal for briquette plants and poultry bedding."
    },
    {
      id: 10,
      title: "Empty 200L HDPE Industrial Drums",
      price: "₹ 650 / piece",
      numericPrice: 650,
      meta: "45 PIECES • TRIPLE RINSED",
      category: "Plastic & Packaging",
      location: "Udyambag",
      date: "5 DAYS AGO",
      createdAt: 1732740000,
      featured: true,
      status: "approved",
      seller: "KLE Industrial Coatings",
      images: [PHOTOS.industrialDrums, PHOTOS.warehouseBarrels, PHOTOS.plasticWaste],
      description: "Clean blue tight-head HDPE drums previously holding water-based emulsions. Triple-rinsed and ready for non-food industrial storage."
    },
    {
      id: 11,
      title: "Boiler Fly Ash & Bottom Ash",
      price: "Contact Seller",
      numericPrice: null,
      meta: "18 TONNES • BULK TIPPER LOAD",
      category: "Other Byproducts",
      location: "Honaga",
      date: "6 DAYS AGO",
      createdAt: 1732650000,
      featured: false,
      status: "approved",
      seller: "Honaga Process Steam Unit",
      images: [PHOTOS.sandConveyor, PHOTOS.quarryAggregate],
      description: "Consistent biomass-fired boiler ash suitable for fly-ash brick manufacturers and road sub-base contractors around Belagavi."
    }
  ];

  function escapeXml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function createFallbackDataUri(categoryName, title) {
    const cat = categories.find(c => c.name === categoryName) || categories[5];
    const safeCode = escapeXml(cat.code);
    const shortCat = escapeXml(String(categoryName || "INDUSTRIAL").toUpperCase());
    const shortTitle = escapeXml(String(title || categoryName || "Material").slice(0, 30));

    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">
        <defs>
          <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="${cat.bg}" />
            <stop offset="100%" stop-color="#e5e7eb" />
          </linearGradient>
        </defs>
        <rect width="800" height="600" fill="url(#bg)" />
        <circle cx="400" cy="250" r="88" fill="${cat.fg}" fill-opacity="0.14" />
        <text x="400" y="262" text-anchor="middle" font-family="system-ui, sans-serif" font-size="32" font-weight="800" fill="${cat.fg}" letter-spacing="3">${safeCode}</text>
        <text x="400" y="385" text-anchor="middle" font-family="system-ui, sans-serif" font-size="22" font-weight="700" fill="${cat.fg}">${shortTitle}</text>
        <text x="400" y="422" text-anchor="middle" font-family="system-ui, sans-serif" font-size="16" font-weight="600" fill="#52525b" letter-spacing="1">${shortCat}</text>
      </svg>
    `.trim();

    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }

  return {
    categories,
    initialListings,
    extraListings,
    createFallbackDataUri
  };
})();
