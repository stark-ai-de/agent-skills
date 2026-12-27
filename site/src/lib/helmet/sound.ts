import type { Effects } from "./score";

// Firefox versions without cancelAndHoldAtTime still need bounded automation.
const hold = (param: AudioParam, time: number) => {
  if (param.cancelAndHoldAtTime === undefined) {
    const { value } = param;
    param.cancelScheduledValues(time);
    param.setValueAtTime(value, time);
  } else {
    param.cancelAndHoldAtTime(time);
  }
};

const clamp = (x: number) => (Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0);

const smooth = (param: AudioParam, value: number, time: number, rate: number) => {
  hold(param, time);
  param.setTargetAtTime(value, time, rate);
};

const ignite = (ctx: BaseAudioContext, master: GainNode) => {
  const launch = ctx.createOscillator();
  const launchGain = ctx.createGain();
  const start = ctx.currentTime;
  launch.type = "sine";
  launch.frequency.setValueAtTime(110, start);
  launch.frequency.exponentialRampToValueAtTime(38, start + 0.55);
  launchGain.gain.setValueAtTime(0, start);
  launchGain.gain.linearRampToValueAtTime(0.1, start + 0.025);
  launchGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);
  launch.connect(launchGain).connect(master);
  launch.start(start);
  launch.stop(start + 0.66);
};

const airflow = (ctx: BaseAudioContext, master: GainNode) => {
  // A finite, locally generated noise loop supplies air and electrical texture.
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let seed = 19_377;

  for (let i = 0; i < data.length; i += 1) {
    seed = (seed * 16_807) % 2_147_483_647;
    data[i] = (seed / 2_147_483_647) * 2 - 1;
  }

  const noise = ctx.createBufferSource();
  const airFilter = ctx.createBiquadFilter();
  const airGain = ctx.createGain();
  noise.buffer = buffer;
  noise.loop = true;
  airFilter.type = "bandpass";
  airFilter.frequency.value = 450;
  airFilter.Q.value = 0.7;
  airGain.gain.value = 0.002;
  noise.connect(airFilter).connect(airGain).connect(master);
  noise.start();

  return { noise, airFilter, airGain };
};

const drive = (ctx: BaseAudioContext, master: GainNode) => {
  const engine = ctx.createOscillator();
  const engineGain = ctx.createGain();
  engine.type = "sine";
  engine.frequency.value = 49;
  engineGain.gain.value = 0.035;
  engine.connect(engineGain).connect(master);
  engine.start();
  const { noise, airFilter, airGain } = airflow(ctx, master);

  const modulate = (fx: Effects, time: number) => {
    const glass = clamp(fx.glass);
    const split = clamp(fx.split);
    const burn = clamp(fx.burn);
    const scan = clamp(fx.scan);
    const poly = clamp(fx.poly);
    smooth(engine.frequency, 49 + burn * 19 + split * 8, time, 0.12);
    smooth(engineGain.gain, 0.035 + burn * 0.025 + poly * 0.008, time, 0.12);
    smooth(airFilter.frequency, 350 + scan * 1800 + glass * 600 + split * 450, time, 0.1);
    smooth(airGain.gain, 0.002 + split * 0.025 + scan * 0.012 + burn * 0.01, time, 0.1);
  };

  return { engine, noise, modulate };
};

const actuator = (ctx: BaseAudioContext, master: GainNode) => {
  const servo = ctx.createOscillator();
  const servoGain = ctx.createGain();
  servo.type = "sawtooth";
  servo.frequency.value = 140;
  servoGain.gain.value = 0;
  servo.connect(servoGain).connect(master);
  servo.start();
  let wasDragging = false;
  let lastServo = -Infinity;
  let lastGlitch = -Infinity;
  let errorArmed = true;

  const pulse = (time: number, frequency: number, amount: number) => {
    hold(servo.frequency, time);
    servo.frequency.setValueAtTime(frequency, time);
    servo.frequency.exponentialRampToValueAtTime(frequency * 0.57, time + 0.16);
    hold(servoGain.gain, time);
    servoGain.gain.linearRampToValueAtTime(amount, time + 0.012);
    servoGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);
  };

  const grab = (time: number, dragging: boolean) => {
    if (dragging !== wasDragging && time - lastServo >= 0.1) {
      pulse(time, dragging ? 260 : 175, 0.035);
      lastServo = time;
    }

    wasDragging = dragging;
  };

  const trigger = (time: number, dragging: boolean, error: number) => {
    grab(time, dragging);

    if (error < 0.25) {
      errorArmed = true;
    }

    if (error > 0.65 && errorArmed && time - lastGlitch >= 1.5 && time - lastServo >= 0.1) {
      pulse(time, 720, 0.025);
      errorArmed = false;
      lastGlitch = time;
    }
  };

  return { servo, trigger };
};

interface Sound {
  update: (fx: Effects, dragging: boolean) => void;
  dispose: () => void;
}

export const createSound = (ctx: BaseAudioContext): Sound => {
  const master = ctx.createGain();
  master.gain.value = 0.6;
  master.connect(ctx.destination);
  ignite(ctx, master);
  const { engine, noise, modulate } = drive(ctx, master);
  const { servo, trigger } = actuator(ctx, master);
  let disposed = false;

  const update = (fx: Effects, dragging: boolean) => {
    if (!disposed) {
      modulate(fx, ctx.currentTime);
      trigger(ctx.currentTime, dragging, clamp(fx.error));
    }
  };

  const dispose = () => {
    if (disposed) {
      return;
    }

    disposed = true;
    const time = ctx.currentTime;
    hold(master.gain, time);
    master.gain.linearRampToValueAtTime(0, time + 0.04);
    engine.stop(time + 0.05);
    noise.stop(time + 0.05);
    servo.stop(time + 0.05);
    servo.addEventListener(
      "ended",
      () => {
        master.disconnect();
      },
      { once: true },
    );
  };

  return { update, dispose };
};
