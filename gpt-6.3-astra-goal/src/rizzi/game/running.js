// Level running, metres and seconds. The pelvis approximates the centre of mass.
// Quartic ground reaction (1 - (2t/contact - 1)^4), per step, with impulse m*g*step. Integrate
// twice from touchdown (-g*flight/2). Height, velocity and acceleration match
// the parabola on both sides of flight, even when the frame misses toe-off.
export function rise(t, step, contact, gravity) {
  if (t >= contact) return gravity * (t - contact) * (step - t) / 2;
  const u = t / contact;
  return gravity * (t * (contact - t) / 2 + step * contact *
    (5 / 8 * u * (u - 1) + (1 - (2 * u - 1) ** 6) / 96));
}

// Cubic Hermite. Slopes are derivatives with respect to the whole swing.
function arc(u, a, b, x, y, dx, dy) {
  const p = (u - a) / (b - a);
  return x + (y - x) * p*p*(3 - 2*p) + (b - a)*p*(1 - p)*((1 - p)*dx - p*dy);
}

export function runningStride(phase, cycle, speed, fast, gravity, ankle, weight) {
  const step = cycle / 2;
  const strike = 0.035;
  const span = 0.54 + 0.028 * fast; // distance travelled over a support
  const contact = Math.min(0.76 * step, span / speed);
  const front = 0.156 + 0.024 * fast;
  const ball = 0.095; // rigid plate's front edge (SOLE)
  const angle = 0.57 + 0.09 * fast;
  const pivot = a => ball * (1 - Math.cos(a)) + ankle * Math.sin(a);
  const height = a => ball * Math.sin(a) - ankle * (1 - Math.cos(a));
  const time = ((phase - strike + 1) % 1) * cycle;

  function foot(t) {
    if (t < contact) {
      const p = Math.max(0, (t / contact - 0.48) / 0.52);
      const a = angle * p*p*(3 - 2*p);
      return { z: front - speed*t + pivot(a), lift: height(a), pitch: -a, flat: p === 0 };
    }
    // Match the backwards speed of the ground at both ends. Heel folds
    // behind the knee first, then the thigh drives through and the foot
    // retracts before loading. Never reverse a world-space planted ankle.
    const u = (t - contact) / (cycle - contact);
    const travel = speed * (cycle - contact);
    const back = front - speed*contact + pivot(angle);
    const rear = -0.47 - 0.065*fast, apex = 0.285 + 0.09*fast;
    const z = u < 0.25 ? arc(u, 0, 0.25, back, rear, -travel, 0)
      : u < 0.89 ? arc(u, 0.25, 0.89, rear, front + travel * 0.039, 0, 0)
      : arc(u, 0.89, 1, front + travel * 0.039, front, 0, -travel);
    const lift = u < 0.42 ? arc(u, 0, 0.42, height(angle), apex, 0.45, 0)
      : arc(u, 0.42, 1, apex, 0, 0, -0.075);
    const pitch = u < 0.31 ? arc(u, 0, 0.31, -angle, -1.38, -2, 0)
      : u < 0.88 ? arc(u, 0.31, 0.88, -1.38, 0.11, 0, 0)
      : arc(u, 0.88, 1, 0.11, 0, 0, 0);
    return { z, lift, pitch, flat: false };
  }
  return { weight, strike, front, duration: contact / cycle,
    dy: rise(time % step, step, contact, gravity),
    left: foot(time), right: foot((time + step) % cycle) };
}

// Directional, planted step for the high passes and locked-on footwork.
// The stance travels exactly opposite the root. The swing reverses its
// velocity smoothly at both ends, including while circling a target.
export function contourStride(c, weight, sideways, along) {
  const cycle=c.cycleTime;
  const speed=c.speed;
  const side=Math.abs(sideways);
  const steep=Math.min(1,Math.abs(c.grade));
  const distance=Math.min(1.998,cycle*speed);
  const reach=Math.min(.556-.23*steep,.536-.307*side);
  const duration=Math.min(.572-side*.126,reach/Math.max(.02,distance));
  const width=.095+.061*side+.015*Math.abs(c.bankGrade||0)+.012*c.fighting;
  const lead=.022*c.grade;
  const strike=.035;
  const at=(sign)=>{
    const time=(c.phase-strike+(sign>0?1:1.5))%1;
    const t=Math.max(0,(time-duration)/(1-duration));
    const s=t*t*t*(10+t*(6*t-15));
    const u=Math.sin(t*Math.PI);
    const raw=distance*(duration*.5-time+s);
    const offset=raw;
    const cross=raw*sideways;
    const lateral=Math.sign(cross)*(Math.abs(cross)<.092?Math.abs(cross):.092+.027*Math.tanh((Math.abs(cross)-.092)/.027));
    const front=.044*c.fighting*sign;
    const loft=(.117+.058*steep+.014*Math.min(speed,2.7)-.036*side)*u*u;
    const pitch=-.343*u*u*(1-t)+.236*t*u*u;
    return {x:width*sign+lateral,z:front+lead+offset*along,lift:loft,pitch,flat:time<duration};
  };
  return {weight,contour:true,strike,duration,front:lead+distance*duration*.5,left:at(1),right:at(-1)};
}
