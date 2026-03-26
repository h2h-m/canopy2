# Canopy Edit Design System

### 1. Overview & Creative North Star
**Creative North Star: The Clinical Curator**
Canopy Edit is designed as a sophisticated, editorial-grade interface for medical knowledge management. It rejects the utilitarian "spreadsheet" aesthetic of traditional medical software in favor of a high-end, academic journal feel. The system balances the cold precision of clinical data with the warmth of human-centric typography and spacious, intentional layouts.

The design breaks the standard "app template" by utilizing extreme typographic contrast—mixing the elegant, serif-based **Newsreader** for headings and the functional, modern **Manrope** for data. Asymmetry is used in cards and nested containers to guide the eye through complex information hierarchies.

### 2. Colors
The palette is rooted in deep clinical blues (`primary: #003358`) and sterile but inviting background tones (`background: #f4faff`).

*   **The "No-Line" Rule:** Sectioning is achieved through background shifts (e.g., `#ffffff` cards on a `#f4faff` background) rather than 1px borders. If a border is essential for definition, it must use `outline-variant` at 30% opacity or lower to maintain a soft transition.
*   **Surface Hierarchy & Nesting:** Depth is created by "stacking" surfaces. A typical stack moves from the base `surface` (#f4faff) to `surface_container_lowest` (#ffffff) for primary input areas, and then uses specialized semantic backgrounds like `#f6fff8` (Emerald/Treatment) or `#fffbfa` (Rose/Error) for contextual highlighting.
*   **The "Glass & Gradient" Rule:** The header utilizes a 80% opacity blur (`backdrop-blur-md`) to maintain a sense of place while scrolling, ensuring the "Editorial" feel is never lost.
*   **Signature Textures:** Use subtle shadow spreads (e.g., `shadow-lg` with low opacity) rather than solid fills to define floating elements like the main CTA.

### 3. Typography
The system uses a dual-font strategy to distinguish between "Status/Labels" and "Information/Content."

*   **Display/Headline:** Newsreader (Serif). Used for the "Canopy Edit" logo and main headers to evoke a sense of authority and history.
*   **Body/Label:** Manrope (Sans-serif). Used for all functional data entry and labels.

**Typography Scale (Extracted Ground Truth):**
*   **Main Title:** 1.75rem (28px), Newsreader, ExtraBold.
*   **Section Headers:** 1.25rem (20px) to 1.5rem (24px).
*   **Body Text:** 0.9375rem (15px) or 0.875rem (14px).
*   **Functional Labels:** 0.625rem (10px) to 0.6875rem (11px), Bold, Uppercase with 0.2em tracking. This wide tracking is a hallmark of the system’s "Editorial" look.

### 4. Elevation & Depth
Elevation is handled through **Tonal Layering** rather than traditional drop shadows, except for interactive elements.

*   **The Layering Principle:** Nested content blocks use distinct color families (Emerald for treatments, Rose for errors) to create intellectual depth without increasing physical height.
*   **Ambient Shadows:**
    *   **Small (shadow-sm):** Used for input fields to give a slight "lift" from the card surface.
    *   **Large (shadow-lg):** Used for category chips and interactive states.
    *   **2XL (shadow-2xl):** Reserved for the Floating Action Button (FAB) at `#003358` with 30% opacity to ensure it sits at the top of the stack.
*   **The "Ghost Border" Fallback:** In the "Card Preview" section, a vertical bar (6px width) of `tertiary` color is used as a high-contrast identifier, replacing a full border.

### 5. Components
*   **Buttons:** Two distinct styles. Primary buttons are deep blue, fully rounded (16px+), with internal shadows. Category buttons are white-filled with a low-opacity `outline-variant` border and wide-tracked uppercase text.
*   **Input Fields:** Ghost-style inputs. No solid border; instead, a 1px ring at 5% opacity that scales to 2px on focus. Backgrounds should be pure white (#ffffff).
*   **Relationship Chips:** Large, rounded-2xl containers with metadata sub-labels (10px) positioned above the primary content (15px).
*   **Floating Navigation:** The bottom nav uses `backdrop-blur-xl` with a white 90% opacity fill. The active state is indicated by a background shape (2xl rounded) rather than just a color change.

### 6. Do's and Don'ts
*   **Do:** Use Newsreader for any term that represents a "Brand" or "Identity" element.
*   **Do:** Use `tracking-widest` (0.2em) for all labels under 12px.
*   **Don't:** Use solid black (#000000). Use `on_surface` (#111d23) for high-contrast text.
*   **Don't:** Use sharp corners. The minimum border-radius for small elements is 0.5rem (lg), while major containers use 2.5rem (3xl).
*   **Do:** Use color semantically. Emerald shades are for "Positive/Treatment," Rose/Red for "Error/Disease."