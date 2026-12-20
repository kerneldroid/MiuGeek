// Reviewed catalog, not an open-ended APOD or Image Library feed. NASA hosts
// third-party works too, so adding an entry requires checking the source credit
// and NASA's usage guidelines. No NASA logos, identifiable people or music.
const LIBRARY = 'https://images-assets.nasa.gov'
const SCIENCE = 'https://assets.science.nasa.gov/content/dam/science/cds/svs'
const GUIDANCE = 'https://www.nasa.gov/nasa-brand-center/images-and-media/'
const photo = (id, title, author, eco, fine) => ({
  id,
  title,
  author,
  provider: 'NASA Image and Video Library',
  sourceUrl: 'https://images.nasa.gov/details/' + id,
  still: Object.fromEntries([['eco', eco], ['fine', fine]].map(([quality, [w, h, size]]) =>
    [quality, {w, h, src: LIBRARY + '/image/' + id + '/' + id + '~' + size + '.jpg'}])),
})
const visual = (id, title, slug, folder, poster, mp4, author = "NASA's Goddard Space Flight Center Scientific Visualization Studio / Ernie Wright") => ({
  id,
  title,
  author,
  provider: 'NASA Scientific Visualization Studio',
  sourceUrl: 'https://science.nasa.gov/svs/' + slug + '/',
  still: {eco: {w: 1024, h: 576, src: SCIENCE + folder + poster}, fine: {w: 1024, h: 576, src: SCIENCE + folder + poster}},
  ...(mp4 && {video: {eco: SCIENCE + folder + mp4 + '360p30.mp4', fine: SCIENCE + folder + mp4 + '720p30.mp4'}}),
})
const svsStill = (id, title, author, slug, path) => visual(id, title, slug, '/', path, null, author)
const catalog = [
  photo('art002e021278', 'A Breathtaking Earthset from Orion', 'NASA / Artemis II', [1280, 853, 'medium'], [1920, 1280, 'large']),
  photo('iss048e046902', 'Clouds over Earth from the International Space Station', 'NASA / Expedition 48', [1279, 851, 'medium'], [1920, 1277, 'large']),
  photo('iss040e117941', 'Aurora during an International Space Station night pass', 'NASA / Expedition 40', [1280, 851, 'medium'], [1920, 1277, 'large']),
  photo('iss029e012564', 'Aurora Borealis and city lights on the horizon', 'NASA / Expedition 29', [1280, 851, 'medium'], [1920, 1277, 'large']),
  photo('PIA17172', 'The Day the Earth Smiled', 'NASA / JPL-Caltech / Space Science Institute', [1280, 497, 'medium'], [1920, 746, 'large']),
  photo('PIA06193', 'The Greatest Saturn Portrait … Yet', 'NASA / JPL / Space Science Institute', [1280, 654, 'medium'], [1920, 981, 'large']),
  visual('svs5039', 'From the Moon to the Earth', 'from-the-moon-to-the-earth', '/a000000/a005000/a005039/', 'moon_to_earth-0375_print.jpg', 'moon_to_earth_'),
  visual('svs5228', 'Lunar South Pole Illumination with Earth and Sun', 'lunar-south-pole-illumination-with-earth-and-sun', '/a000000/a005200/a005228/', 'southpole_earth_sun-1858_print.jpg', 'southpole_earth_sun_'),
  svsStill('svs12564', 'Blue Marble: Earth from MODIS', 'NASA / GSFC · Reto Stockli', 'blue-marble-next-generation-2', 'a010000/a012500/a012564/12564_Blue_Marble_UHD_large-00001_print.jpg'),
  svsStill('svs30319', 'Jupiter Globe from Cassini', 'NASA / JPL / Space Science Institute', 'jupiter-globe-from-cassini', 'a030000/a030300/a030319/jupiter-cassini_print.jpg'),
  svsStill('svs31227', 'Perseverance at Belva Crater', 'NASA / JPL-Caltech / ASU / MSSS', 'perseverance-at-belva-crater', 'a030000/a031200/a031227/perseverance_belva_crater_print.jpg'),
  svsStill('svs14146', 'Black Hole Accretion Disk (Visualization)', 'NASA / GSFC · Jeremy Schnittman', 'black-hole-desktop-and-phone-wallpapers', 'a010000/a014100/a014146/BH_accretion_disk_viz_desktop_print.jpg'),
  svsStill('svs30131', 'Hubble Panoramic View of the Orion Nebula', 'NASA / ESA / M. Robberto (STScI/ESA) / Hubble Space Telescope Orion Treasury Project Team', 'hubble-panoramic-view-of-orion-nebula-reveals-thousands-of-stars-101', 'a030000/a030100/a030131/hs-2006-01-a-full_crop_print.jpg'),
  svsStill('svs12088', 'Solar Flare of April 17, 2016 (SDO)', 'NASA / Solar Dynamics Observatory', 'an-explosion-on-the-sun', 'a010000/a012000/a012088/s1-1024_print.jpg'),
  svsStill('svs4857', 'Global View of Asteroid Bennu', 'NASA / GSFC Scientific Visualization Studio / University of Arizona', 'osiris-rex-detailed-global-views-of-asteroid-bennu', 'a000000/a004800/a004857/bennu_spin_v3_02-1000_print.jpg'),
]
const key = id => 'nasa:' + id
const sourceFor = id => catalog.find(row => key(row.id) === id)
const qualityKey = quality => quality === 'eco' ? 'eco' : 'fine'
// Never trust cached or remote-provided URLs; recover them only from checked-in records.
const nasaVideo = (id, quality) => sourceFor(id)?.video?.[qualityKey(quality)]
const nasaCredit = id => {
  const row = sourceFor(id)
  return row ? { href: row.sourceUrl, provider: row.provider, author: row.author, guidance: GUIDANCE } : null
}
const validNasaMedia = (url, type) => typeof url === 'string' && (type === 'image/jpeg' || type === 'video/mp4') &&
  catalog.some(row => ['eco', 'fine'].some(quality =>
    url === (type === 'image/jpeg' ? row.still[quality].src : row.video?.[quality])))
function nasaCandidates(exclude, quality, preferVideo = false, standalone = false) {
  // NASA SVS allows cross-origin media. Image Library thumbnails may not allow local-file origins.
  const pool = standalone ? catalog.filter(row => row.still.eco.src.startsWith(SCIENCE + '/')) : catalog
  const ids = new Set(pool.map(row => key(row.id)))
  // Exclude the last N − 1 distinct scenes, newest first. After a complete
  // round only the least recently seen scene becomes eligible again.
  const recent = new Set([...new Set(exclude)].filter(id => ids.has(id)).slice(0, pool.length - 1))
  const rows = pool.filter(row => !recent.has(key(row.id)))
  const candidates = rows.map(row => ({
    id: key(row.id), ...row.still[qualityKey(quality)], title: row.title, author: row.author,
    hasVideo: Boolean(row.video),
  }))
  return preferVideo
    ? [candidates.filter(item => item.hasVideo), candidates.filter(item => !item.hasVideo)]
    : [candidates]
}

export { nasaCandidates, nasaCredit, nasaVideo, validNasaMedia }
