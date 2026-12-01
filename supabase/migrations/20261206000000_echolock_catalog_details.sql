update public.catalog_items
set
  tagline = 'Two timelines. One escape.',
  description = 'ECHOLOCK is a cinematic sci-fi puzzle game from Zephyr Game Studio. Guide one character across the Present and Echo worlds: every move affects both timelines. Navigate switches, doors, portals and hazards through a story campaign, then take on daily puzzles, Time Attack and Paradox challenges. Free to play in your browser; progress and scores are saved on this device.',
  features = array[
    'Synchronized puzzles across Present and Echo worlds',
    '20 story levels, plus daily and Paradox puzzles',
    'Time Attack with keyboard and touch controls'
  ]::text[],
  price_label = 'Free to play'
where kind = 'product' and slug = 'echolock';
