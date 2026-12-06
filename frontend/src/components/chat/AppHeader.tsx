export const AppHeader: React.FC = () => {
  return (
    <header data-testid="app-header" className="app-header">
      <div className="header-inner">
        <div className="header-brand">
          <svg
            className="header-mark"
            viewBox="0 0 32 32"
            role="img"
            aria-label="ArcGIS Documentation Guide mark"
          >
            <circle cx="16" cy="16" r="14" fill="#0079c1" />
            <circle cx="16" cy="16" r="6" fill="#ffffff" />
            <circle cx="16" cy="16" r="2.5" fill="#0079c1" />
          </svg>
          <span data-testid="header-wordmark" className="header-wordmark">
            ArcGIS Documentation Guide
          </span>
          <span data-testid="header-source-tag" className="header-tag">
            <span data-testid="header-tag">Pro · ArcMap</span>
          </span>
        </div>
        <a
          data-testid="header-docs-link"
          className="app-docs-link"
          href="https://pro.arcgis.com/en/pro-app/latest/"
          target="_blank"
          rel="noopener noreferrer"
        >
          Esri docs
        </a>
      </div>
    </header>
  );
};
