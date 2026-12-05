export const AppHeader: React.FC = () => {
  return (
    <header data-testid="app-header" className="app-header text-center pt-8 pb-4 px-6">
      <svg
        className="h-10 w-10 mx-auto mb-4"
        viewBox="0 0 32 32"
        role="img"
        aria-label="ArcGIS Documentation Guide mark"
      >
        <circle cx="16" cy="16" r="14" fill="#0079c1" />
        <circle cx="16" cy="16" r="6" fill="#ffffff" />
        <circle cx="16" cy="16" r="2.5" fill="#0079c1" />
      </svg>
      <p className="text-2xl font-semibold tracking-tight">
        ArcGIS Documentation Guide
      </p>
      <p className="text-sm text-slate-500 mt-1">
        AI-powered Q&amp;A for ArcGIS Pro and ArcMap documentation
      </p>
      <a
        data-testid="header-docs-link"
        className="app-docs-link"
        href="https://pro.arcgis.com/en/pro-app/latest/get-started/get-started.htm"
        target="_blank"
        rel="noopener noreferrer"
      >
        Docs
      </a>
    </header>
  );
};
