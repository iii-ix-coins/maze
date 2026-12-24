# Shared styles

The shared site frame, navigation, typography and theme rules live in this directory. Feature-specific page styles are loaded from their owning feature directories, including Home, Miner, Explore, Profile and Notifications. Every active HTML page loads the single Vite entry `site.css`.

The bottom dock uses one shared geometry contract across the five routes. Feature styles should consume semantic theme tokens rather than reintroducing page-specific navigation or body modes.
