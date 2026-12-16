let context
let enabled = true
export function unlock() {
  if (!window.AudioContext) return
  context ??= new AudioContext()
  if (context.state==='suspended') context.resume().catch(()=>{})
}
export function audio(value) { enabled = value }
function note(hz, duration, volume, offset = 0, type = 'sine', end = hz) {
  if (!enabled || !context || context.state !== 'running') return
  const t = context.currentTime + offset
  const gain = context.createGain()
  const voice = context.createOscillator()
  voice.type = type
  voice.frequency.setValueAtTime(hz,t)
  voice.frequency.exponentialRampToValueAtTime(end,t + duration)
  gain.gain.setValueAtTime(.0001,t)
  gain.gain.linearRampToValueAtTime(volume,t+.003)
  gain.gain.exponentialRampToValueAtTime(.0001,t+duration)
  voice.connect(gain).connect(context.destination)
  voice.start(t)
  voice.stop(t+duration+.01)
}
export function sound(what) {
  switch (what) {
    case 'super': note(153,.43,.18,0,'triangle',64); note(1235,.46,.13,.06,'sine',1900); break
    case 'replay': note(324,.62,.12,0,'triangle',73); break
    case 'react': note(733,.16,.06,0,'sine',988); break
    case 'click': note(455,.095,.1,0,'sine',720); break
    case 'bounce': note(780,.066,.085,0,'sine',520); note(190,.08,.05); break
    case 'perfect': note(1046,.19,.08,.023); note(1568,.28,.07,.066)
    // fall through
    case 'hit': note(467,.105,.21,0,'triangle',205); note(1500,.04,.074,0,'sine',730); break
    case 'lose': note(320,.24,.1,0,'triangle',170); break
    case 'point': [660,880].forEach((n,i)=>note(n,.2,.11,.072*i)); break
    case 'win': [523,659,784,1046].forEach((n,i)=>note(n,.42,.13,.105*i,'triangle')); break
  }
}
