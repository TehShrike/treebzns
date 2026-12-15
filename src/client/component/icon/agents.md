# Icons

Font Awesome icons in this folder use the **Classic Solid** style from Font Awesome Free.

Find icons by searching Font Awesome with the Classic Solid filter: https://fontawesome.com/search?ic=free&s=solid

Each icon has a page like https://fontawesome.com/icons/classic/solid/trash-can. Copy the SVG from that page.

Each icon is one component, such as `TrashCanIcon.svelte`. Keep the license comment that comes with the SVG. Give the `svg` element `aria-hidden="true"` and style it with `width: 1em`, `height: 1em`, and `fill: currentColor`.

Use a 640 by 640 `viewBox` so that every icon has the same size and padding. The SVG from the icon page already uses that grid. The SVGs in the `@fortawesome/fontawesome-free` npm package use a tight `viewBox` instead. To put one of those on the grid, offset its `viewBox` so that the icon is centered. For example, a `0 0 448 512` icon becomes `-96 -64 640 640`.
