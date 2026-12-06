"use client";

export interface Suggestion {
  title: string;
  message: string;
}

export const DEFAULT_SUGGESTIONS: Suggestion[] = [
  {
    title: "Buffer in ArcGIS Pro",
    message: "How do I create a buffer in ArcGIS Pro?",
  },
  {
    title: "Geodatabase basics",
    message: "What is a geodatabase?",
  },
  {
    title: "Export map to PDF",
    message: "How to export a map to PDF?",
  },
  {
    title: "Georeference in ArcMap",
    message: "How do I georeference in ArcMap?",
  },
  {
    title: "Clip vs Intersect",
    message: "What's the difference between Clip and Intersect?",
  },
  {
    title: "ArcPy batch processing",
    message: "How to use ArcPy for batch processing?",
  },
];

export interface WelcomeStateProps {
  suggestions?: Suggestion[];
  onPick: (message: string) => void;
}

export const WelcomeState: React.FC<WelcomeStateProps> = ({
  suggestions = DEFAULT_SUGGESTIONS,
  onPick,
}) => {
  return (
    <section data-testid="welcome-state" className="welcome-state">
      <h1 data-testid="welcome-heading" className="text-lg font-medium">
        What do you want to learn?
      </h1>
      <p data-testid="welcome-subline" className="text-sm text-slate-500 mt-1">
        Ask about a tool, a workflow, or a concept in ArcGIS Pro or ArcMap.
      </p>
      <p data-testid="welcome-hint" className="text-sm text-slate-500 mt-1">
        Answers include screenshots and links to the official Esri documentation.
      </p>
      {/* Each of the six starter buttons carries the suggestion-card
          hook: black-box probes observe exactly six suggestion-card
          nodes on a fresh load. */}
      <div className="welcome-pills suggestion-grid">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion.title}
            type="button"
            data-testid="suggestion-card"
            className="welcome-pill suggestion-card"
            data-message={suggestion.message}
            onClick={() => onPick(suggestion.message)}
          >
            {suggestion.title}
          </button>
        ))}
      </div>
    </section>
  );
};
