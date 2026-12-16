/**
 * Old product addresses Google still knows → current ones (Search Console, «Not found (404)», 16.12.2026).
 * Slugs only: next.config.mjs adds /product/ and the language.
 * If a target colour is switched off later, the product page itself sends the visitor to another colour.
 */
export const productRedirects = {
  // Same product and colour, the slug changed
  'zhinocha-nichna-sorochka-rankova-nizhnist-chayna-roza-sku-0009': 'zhinocha-nichna-sorochka-rankova-nizhnist-chajna-roza',
  'zhinocha-nichna-sorochka-rankova-nizhnist-molochna-sku-0009': 'zhinocha-nichna-sorochka-rankova-nizhnist-molochnij',
  'zhinocha-nichna-sorochka-rankova-nizhnist-cavova-sku-0009': 'zhinocha-nichna-sorochka-rankova-nizhnist-kavovij',
  'zhinocha-nichna-sorochka-rankova-nizhnist-chervona-sku-0009': 'zhinocha-nichna-sorochka-rankova-nizhnist-chervonij',
  'zhinocha-nichna-sorochka-rankova-nizhnist-chervonyi-sku-009': 'zhinocha-nichna-sorochka-rankova-nizhnist-chervonij',
  'zhinocha-pizhama-z-shortamy-rankova-nizhnist-cavova-sku-0010': 'zhinocha-pizhama-rankova-nizhnist-kavovij',
  'zhinocha-pizhama-z-shortamy-rankova-nizhnist-chaina-roza-sku-0010': 'zhinocha-pizhama-rankova-nizhnist-chajna-roza',
  'zhinocha-pizhama-z-shortamy-rankova-nizhnist-chorna-sku-0010': 'zhinocha-pizhama-rankova-nizhnist-chornij',
  'zhinocha-pizhama-z-shortamy-rankova-nizhnist-bezheva-sku-0010': 'zhinocha-pizhama-rankova-nizhnist-bezhevij',
  'zhinocha-pizhama-z-shortamy-rankova-nizhnist-synia-sku-0010': 'zhinocha-pizhama-rankova-nizhnist-sinij',
  'zhinocha-maika-komfort-chervona-sku-0018': 'zhinocha-majka-komfort-chervonij',
  'zhinocha-maika-komfort-molochna-sku-0018': 'zhinocha-majka-komfort-molochnij',
  'zhinocha-maika-komfort-shokoladna-sku-0018': 'zhinocha-majka-komfort-shokoladnij',
  'zhinocha-nichna-sorochka-nasoloda-synia-sku-0025': 'zhinocha-nichna-sorochka-nasoloda-sinij',
  'zhinocha-nichna-sorochka-nasoloda-molochna-sku-0025': 'zhinocha-nichna-sorochka-nasoloda-molochnij',
  'zhinocha-nichna-sorochka-nasoloda-chervona-sku-0025': 'zhinocha-nichna-sorochka-nasoloda-chervonij',
  'zhinocha-pizhama-flamingo-bezhevij-print-copy': 'zhinocha-pizhama-flamingo-bezhevij-print',

  // Old cards without a colour → one colour of the same model
  'shorti-svitova-rosa-0239-3-239-1781788349185': 'zhinochi-shorti-svitankova-rosa-kremovij',
  'mayka-svitova-rosa-0239-2-239-1781788319531': 'zhinocha-majka-svitova-rosa-kremovij',
  'komplekt-nizhna-prostota-0217-0217': 'zhinochij-komplekt-nizhna-prostota-chornij',
  'komplekt-nizhna-prostota-0217-217': 'zhinochij-komplekt-nizhna-prostota-chornij',
  'pizhama-provans-0236-236': 'zhinocha-pizhama-provans-molochnij-z-buzkovim-print',
  'khalat-nizhna-orkhideya-0159-0159': 'zhinochij-halat-nizhna-orhideya-chornij',
  'khalat-rankova-nizhnist-0073-73': 'zhinochij-halat-rankova-nizhnist-molochnij',
  'khalat-orkhideya-0211-211': 'zhinochij-halat-orhideya-chornij',
  'pizhama-nichna-magiya-0166-166': 'zhinocha-pizhama-nichna-magiya-molochnij',
  'khalat-nasoloda-0030-30': 'zhinochij-halat-nasoloda-molochnij',
  'komplekt-litniy-briz-0238-238': 'zhinocha-pizhama-litnij-briz-bezhevij',
}
