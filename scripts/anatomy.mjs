// How the Explorer's anatomy was made: BodyParts3D's meshes (CC BY, see ANATOMY_CREDIT) turned into the small files in
// src/renderer/src/lib/explore/models. Only needed to redo them: it reads the BodyParts3D download from the folder it's run in.
// BodyParts3D → one small file per model: parts named, merged, thinned out, positions in 16 bits.
import fs from 'node:fs'
import { MeshoptSimplifier as S } from 'meshoptimizer' // (npm install --no-save meshoptimizer)
await S.ready
const names = JSON.parse(fs.readFileSync('names.json')), path = JSON.parse(fs.readFileSync('path.json'))
const ids = Object.keys(names).filter((i) => names[i])
const isa = fs.readFileSync('raw/isa_element_parts.txt', 'utf8').split(/\r?\n/).slice(1).map((l) => l.split('\t'))
const isaSet = (n) => new Set(isa.filter((x) => x[1] === n).map((x) => x[2]))
const cap = (s) => s[0].toUpperCase() + s.slice(1)
const ORD = { First: '1st', Second: '2nd', Third: '3rd', Fourth: '4th', Fifth: '5th', Sixth: '6th', Seventh: '7th', Eighth: '8th', Ninth: '9th', Tenth: '10th', Eleventh: '11th', Twelfth: '12th' }
// A rule: [what the name must match, layer, the part's name (default: its own)]
const SIDE = /^(Left|Right) /
const only = (side) => (n) => !new RegExp(side === 'Left' ? '\\bright\\b' : '\\bleft\\b', 'i').test(n)
const bones = isaSet('bone organ')
const MODELS = {
  skeleton: { budget: 110000, rules: [
    [/^(Frontal bone|Occipital bone|Ethmoid|Sphenoid bone|Vomer|Mandible)$|(parietal|temporal|zygomatic|nasal|lacrimal|palatine) bone$|maxilla$|nasal concha$|^Hyoid/, 'skull', (n) => (/^Hyoid/.test(n) ? 'Hyoid bone' : n)],
    [/^Intervertebral disk/, 'discs', () => 'Intervertebral discs'], [/^(Atlas|Axis|Sacrum|Coccyx)$|vertebra$/, 'spine'],
    [/ rib$|sternum|^Manubrium|^Xiphoid/, 'chest'], [/costal cartilage$/, 'cartilage', () => 'Costal cartilages'],
    [/(clavicle|scapula|humerus|radius|ulna)$/, 'arm'],
    [/(scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate)$|metacarpal bone$|phalanx of .*(finger|thumb)$/, 'hand'],
    [/(hip bone|femur|patella|tibia|fibula)$/, 'leg'],
    [/(calcaneus|talus|cuboid bone|cuneiform bone)$|^Navicular|metatarsal bone$|phalanx of .*toe$/, 'foot'] ] },
  skull: { budget: 90000, rules: [
    [/^(Frontal bone|Occipital bone)$|(parietal|temporal) bone$/, 'vault'], [/^(Ethmoid|Sphenoid bone|Vomer)$/, 'base'],
    [/(zygomatic|nasal|lacrimal|palatine) bone$|maxilla$|inferior nasal concha$/, 'face'], [/^Mandible$/, 'face'],
    [/tooth$/, 'teeth', (n) => cap(n.replace(/ secondary /, ' ').replace(/ tooth$/, ''))], [/^Hyoid/, 'neck', () => 'Hyoid bone'], [/^(Atlas|Axis)$/, 'neck'] ] },
  hand: { budget: 45000, pick: only('Left'), rules: [[/left (scaphoid|lunate|triquetral|pisiform|trapezium|trapezoid|capitate|hamate)$/i, 'wrist'], [/left .* metacarpal bone$/i, 'palm'], [/phalanx of left .*(finger|thumb)$/, 'fingers'], [/^Left (radius|ulna)$/, 'forearm']] },
  foot: { budget: 45000, pick: only('Left'), rules: [[/^Left (calcaneus|talus|cuboid bone|.*cuneiform bone)$|^Navicular/, 'heel'], [/^Left .*metatarsal bone$/, 'arch'], [/phalanx of left .*toe$/, 'toes'], [/^Left (tibia|fibula)$/, 'leg']] },
  heart: { budget: 90000, rules: [
    [/^Cavity of|^Wall of (left|right) atrium$/, null, null],
    [/^Wall of/, 'walls'], [/^Cavity of/, 'chambers', (n) => cap(n.replace('Cavity of ', ''))],
    [/(cusp|leaflet) of (aortic|mitral|tricuspid|pulmonary) valve$/, 'valves', (n) => cap(/(aortic|mitral|tricuspid|pulmonary) valve/.exec(n)[0])],
    [/papillary muscle/, 'inside', (n) => `Papillary muscles of ${/right|left/.exec(n)[0]} ventricle`],
    [/circumflex branch of left coronary/i, 'coronary', () => 'Circumflex artery'], [/anterior interventricular branch|anterior descending branch/i, 'coronary', () => 'Left anterior descending artery'], [/trunk of left coronary/i, 'coronary', () => 'Left main coronary artery'],
    [/posterior interventricular branch of right/i, 'coronary', () => 'Posterior descending artery'], [/of right coronary artery$|conus artery/i, 'coronary', () => 'Right coronary artery'],
    [/cardiac vein$|^Coronary sinus$|marginal vein$/, 'coronary', (n) => (n === 'Coronary sinus' ? n : n === 'Great cardiac vein' ? n : 'Small cardiac veins')],
    [/^(Ascending aorta|Arch of aorta|Pulmonary trunk|Superior vena cava)$/, 'vessels'], [/^(Left|Right) pulmonary artery$/, 'vessels'], [/^(Left|Right) (superior|inferior) pulmonary vein$/, 'vessels', () => 'Pulmonary veins'] ] },
  brain: { budget: 130000, rules: [
    [/(frontal gyrus|precentral gyrus)$/, 'frontal'], [/(postcentral gyrus|angular gyrus|supramarginal gyrus|parietal lobule)$/, 'parietal'], [/(temporal gyrus|fusiform gyrus|parahippocampal gyrus)$/, 'temporal'], [/occipital lobe$/, 'occipital'], [/(insula|cingulate gyrus)$/, 'deep'],
    [/^Cerebellum$/, 'cerebellum'], [/^(Midbrain|Pons|Medulla oblongata)$/, 'stem'], [/hippocampus$|^Hypothalamus$|^Pineal body$|^(Left|Right) internal capsule$|^Pituitary gland$|^(Left|Right) thalamus$/, 'deep'], [/lateral ventricle$|^(Third|Fourth) ventricle$|^Cerebral aqueduct$/, 'ventricles'] , [/corpus callosum|amygdal|caudate nucleus|putamen|pallid/i, 'deep'], [/^Optic chiasm$|optic nerve$/, 'nerves']] },
  eye: { budget: 60000, pick: only('Left'), rules: [[/left sclera/i, 'wall'], [/left cornea/i, 'wall'], [/left choroid/i, 'wall', () => 'Left choroid'], [/part of left retina/i, 'wall', () => 'Left retina'], [/left iris|left lens$|left vitreous body/i, 'inside'], [/suspensory ligament of left lens/i, 'inside'], [/anterior chamber of left/i, 'inside'], [/^Left optic nerve$/, 'nerve'], [/^Left (superior|inferior|lateral|medial) rectus$|^Left (superior|inferior) oblique$|^Left levator palpebrae/, 'muscles'], [/^Left lacrimal gland/, 'gland']] },
  breathing: { budget: 120000, rules: [
    [/^(Thyroid cartilage|Cricoid cartilage|Epiglottis)$/, 'voice'], [/vocal ligament$/, 'voice', () => 'Vocal cords'], [/arytenoid cartilage$/, 'voice', () => 'Arytenoid cartilages'], [/^Hyoid/, 'voice', () => 'Hyoid bone'],
    [/^Trachea$/, 'airway'], [/^Left main bronchus$|^Right main bronchus/, 'airway', (n) => n.replace(' proper', '')],
    [/bronchus|bronchial/i, 'tree', (n) => (/left|lingula/i.test(n) ? 'Left bronchial tree' : 'Right bronchial tree')],
    [/^(Left|Right) pulmonary artery$|^Pulmonary trunk$/, 'blood'], [/pulmonary vein$/, 'blood', () => 'Pulmonary veins'], [/^Diaphragm$/, 'muscle'] ] },
  digestion: { budget: 120000, rules: [[/^(Tongue|Esophagus|Stomach|Duodenum|Gallbladder|Appendix|Cecum|Rectum|Spleen)$/, null, null],
    [/^Tongue$/, 'mouth'], [/(submandibular|sublingual|parotid) gland$/, 'mouth'], [/^(Esophagus|Stomach)$/, 'upper'], [/^Duodenum$/, 'small'], [/jejunum$/, 'small', () => 'Jejunum'], [/ileum$/, 'small', () => 'Ileum'],
    [/^(Ascending|Transverse|Descending|Sigmoid) colon$|^(Cecum|Appendix|Rectum)$/, 'large'], [/^Gallbladder$|common hepatic duct|cystic duct|^(Common )?bile duct/i, 'helpers'], [/^(Parenchyma of pancreas|Pancreas)$/, 'helpers', () => 'Pancreas'], [/^Pancreatic duct/, 'helpers', () => 'Pancreatic duct'],
    [/hepatic (vein|biliary)|segmental (branch|tributary) of .*(portal|hepatic)|portal vein|hepatic duct|caudate lobe|hepatic artery/i, 'liver', (n) => (/portal/i.test(n) ? 'Portal vein' : /hepatic vein|tributary/i.test(n) ? 'Hepatic veins' : /artery/i.test(n) ? 'Hepatic artery' : /^Caudate lobe of liver/.test(n) ? n : 'Bile ducts of the liver')]] },
  kidneys: { budget: 45000, rules: [[/^(Left|Right) (kidney|ureter)$/, 'urinary'], [/^(Urinary bladder|Urethra)$/, 'urinary'], [/^(Left|Right) adrenal gland$/, 'glands'], [/renal artery$/, 'blood', (n) => (/left/i.test(n) ? 'Left renal artery' : 'Right renal artery')], [/renal vein$/, 'blood'], [/^(Abdominal aorta|Inferior vena cava)$/, 'blood']] },
  vessels: { budget: 130000, rules: [
    [/^(Ascending aorta|Arch of aorta)$/, 'arteries'], [/^(Descending thoracic aorta|Descending aorta)$/, 'arteries', () => 'Thoracic aorta'], [/^Abdominal aorta$/, 'arteries'], [/^Brachiocephalic artery$/, 'arteries'], [/^(Left|Right) (common carotid|internal carotid|external carotid|subclavian|axillary|brachial|radial|ulnar|renal|common iliac|external iliac|internal iliac|femoral|popliteal|anterior tibial|posterior tibial|fibular) artery$/, 'arteries'], [/^(Celiac trunk|Trunk of superior mesenteric artery|Inferior mesenteric artery|Splenic artery)$/, 'arteries', (n) => n.replace('Trunk of superior', 'Superior')],
    [/^(Superior|Inferior) vena cava$/, 'veins'], [/^(Left|Right) (internal jugular|external jugular|brachiocephalic|subclavian|axillary|cephalic|basilic|common iliac|external iliac|internal iliac|femoral|popliteal|great saphenous|small saphenous|renal|anterior tibial|posterior tibial) vein$/, 'veins'], [/^(Azygos vein|Hepatic portal vein)$/, 'veins'],
    [/^Cavity of/, 'heart', (n) => cap(n.replace('Cavity of ', ''))], [/^Pulmonary trunk$|^(Left|Right) pulmonary artery$/, 'lungs'], [/pulmonary vein$/, 'lungs', () => 'Pulmonary veins']] },
  muscles: { budget: 190000, muscle: true }
}
const MUSCLE = (n) => {
  const s = (/\b(left|right)\b/i.exec(n)?.[0] ?? '').replace(/^./, (c) => c.toUpperCase())
  const list = [['face', /orbicularis|zygomaticus|buccinator|masseter|temporalis|frontal belly|occipitofrontalis|nasalis|depressor anguli|levator labii|mentalis|risorius/i], ['neck', /sternocleidomastoid|platysma|scalenus|sternohyoid|omohyoid|splenius capitis|digastric/i], ['chest', /pectoralis|serratus anterior|intercostal|^Diaphragm|subclavius/i], ['belly', /external oblique|internal oblique|rectus abdominis|transversus abdominis|psoas major|iliacus|quadratus lumborum/i], ['back', /trapezius|latissimus|rhomboid|levator scapulae|longissimus thoracis|iliocostalis lumborum|spinalis thoracis|teres|infraspinatus|supraspinatus|subscapularis/i], ['arm', /deltoid|biceps brachii|triceps brachii|brachialis|brachioradialis|coracobrachialis|pronator|supinator|(flexor|extensor) (carpi|digitorum(?! (longus|brevis))|pollicis|digiti minimi)|palmaris longus|extensor indicis|anconeus|abductor pollicis longus/i], ['hip', /glute|piriformis|tensor fasciae|obturator|gemellus|quadratus femoris|iliotibial/i], ['leg', /sartorius|gracilis|rectus femoris|vastus|adductor (longus|magnus|brevis)|pectineus|biceps femoris|semitendinosus|semimembranosus|gastrocnemius|soleus|tibialis|fibularis|popliteus|plantaris$|(extensor|flexor) (digitorum|hallucis) longus/i]]
  const hit = /pronator teres/i.test(n) ? ['arm'] : list.find(([, r]) => r.test(n)); if (!hit) return null
  let name = n.replace(/ muscle$/, '').replace(/ of (left|right) (foot|hand)$/, '')
  const of = [['pronator teres', 'pronator teres'], ['flexor carpi ulnaris', 'flexor carpi ulnaris'], ['flexor pollicis brevis', 'flexor pollicis brevis'], ['deltoid', 'deltoid'], ['trapezius', 'trapezius'], ['pectoralis major', 'pectoralis major'], ['biceps brachii', 'biceps brachii'], ['triceps brachii', 'triceps brachii'], ['biceps femoris', 'biceps femoris'], ['gastrocnemius', 'gastrocnemius'], ['latissimus dorsi', 'latissimus dorsi'], ['intercostal', 'intercostals'], ['occipitofrontalis', 'occipitofrontalis'], ['digastric', 'digastric']].find(([k]) => n.toLowerCase().includes(k))
  if (of) name = of[0] === 'intercostal' ? 'Intercostals' : `${s} ${of[1]}`.trim()
  return [hit[0], cap(name)]
}
const readObj = (id) => { const v = [], f = []; for (const l of fs.readFileSync(path[id], 'utf8').split('\n')) { if (l[0] === 'v' && l[1] === ' ') { const p = l.split(/\s+/); v.push(+p[1], +p[2], +p[3]) } else if (l[0] === 'f') { const p = l.trim().split(/\s+/).slice(1).map((x) => parseInt(x) - 1); for (let i = 2; i < p.length; i++) f.push(p[0], p[i - 1], p[i]) } } return [v, f] }
const out = process.argv[2], want = process.argv.slice(3)
for (const [key, m] of Object.entries(MODELS)) {
  if (want.length && !want.includes(key)) continue
  const parts = new Map()
  for (const id of ids) {
    const n = names[id]; if (m.pick && !m.pick(n)) continue
    let hit
    if (/arter|vein|taenia|nerve/i.test(n) && !/optic nerve/i.test(n) && ['skeleton', 'skull', 'brain', 'muscles', 'eye'].includes(key)) continue
    if (m.muscle) hit = MUSCLE(n); else { const r = m.rules.find(([re, layer]) => layer && re.test(n)); hit = r && [r[1], r[2] ? r[2](n) : n] }
    if (!hit) continue
    const k = hit.join('|'); if (!parts.has(k)) parts.set(k, { layer: hit[0], name: hit[1], ids: [] }); parts.get(k).ids.push(id)
  }
  const ps = [...parts.values()].map((p) => { const v = [], f = []; for (const id of p.ids) { const [a, b] = readObj(id); const o = v.length / 3; for (const x of a) v.push(x); for (const x of b) f.push(x + o) } return { ...p, v: new Float32Array(v), f: new Uint32Array(f) } })
  const area = (p) => { let s = 0; for (let i = 0; i < p.f.length; i += 3) { const [a, b, c] = [p.f[i] * 3, p.f[i + 1] * 3, p.f[i + 2] * 3]; const u = [0, 1, 2].map((k) => p.v[b + k] - p.v[a + k]), w = [0, 1, 2].map((k) => p.v[c + k] - p.v[a + k]); s += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2 } return s }
  const THIN = /external oblique|platysma|trapezius|Intercostals|transversus/i // (sheets: thinned out too far, they tear)
  const weight = ps.map((p) => Math.pow(area(p), 0.6) * (THIN.test(p.name) ? 2.6 : 1)), W = weight.reduce((a, b) => a + b, 0)
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of ps) for (let i = 0; i < p.v.length; i++) { const k = i % 3; lo[k] = Math.min(lo[k], p.v[i]); hi[k] = Math.max(hi[k], p.v[i]) }
  const span = Math.max(...hi.map((h, k) => h - lo[k])), head = [], bufs = []; let at = 0, tris = 0
  ps.forEach((p, i) => {
    const target = Math.min(p.f.length, Math.max(120, Math.round((m.budget * weight[i]) / W)) * 3)
    let [ix] = S.simplify(p.f, p.v, 3, target, 0.05, []); if (ix.length > target * 1.6) [ix] = S.simplifySloppy(p.f, p.v, 3, null, target, 0.05)
    const map = new Map(), pos = [], idx = []
    for (const j of ix) { let t = map.get(j); if (t == null) { t = pos.length / 3; map.set(j, t); for (let k = 0; k < 3; k++) pos.push(Math.round(((p.v[j * 3 + k] - lo[k]) / span) * 65535)) } idx.push(t) }
    const P = Buffer.from(new Uint16Array(pos).buffer), big = pos.length / 3 > 65535, I = Buffer.from((big ? new Uint32Array(idx) : new Uint16Array(idx)).buffer)
    const pad = (b) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]) : b)
    head.push({ name: p.name, layer: p.layer, p: [at, pos.length], i: [at + pad(P).length, idx.length, big ? 4 : 2] }); bufs.push(pad(P), pad(I)); at += pad(P).length + pad(I).length; tris += idx.length / 3
  })
  let json = Buffer.from(JSON.stringify({ lo, span, parts: head })); json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)])
  const n = Buffer.alloc(4); n.writeUInt32LE(json.length)
  fs.writeFileSync(`${out}/${key}.bin`, Buffer.concat([n, json, ...bufs]))
  console.log(key, ps.length, 'parts', Math.round(tris / 1000) + 'k tris', Math.round((at + json.length) / 1024) + ' KB'); if (!process.env.Q) console.log('   ' + [...new Set(ps.map((p) => p.layer + ':' + p.name.replace(SIDE, '').replace(/ of (left|right) /, ' of ')))].sort().join('; '))
}
