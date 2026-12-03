/**
 * Scientific multi-band vocal DSP telemetry bus driven by active modal <video> AnalyserNode.
 * Tracks overall vocal articulation energy, low-end chest fundamental (f0), and spectral onset flux.
 */
class SpeechReactiveBus {
  private energy = 0;
  private bass = 0;
  private flux = 0;
  private rippleImpulse = 0;
  private speaking = false;

  setSpectrum(rawEnergy: number, rawBass: number, rawFlux: number): void {
    const gated = rawEnergy > 0.075 ? (rawEnergy - 0.075) / 0.925 : 0;
    const attackE = gated > this.energy ? 0.38 : 0.11;
    this.energy += (gated - this.energy) * attackE;

    const gatedBass = rawBass > 0.06 ? (rawBass - 0.06) / 0.94 : 0;
    const attackB = gatedBass > this.bass ? 0.3 : 0.09;
    this.bass += (gatedBass - this.bass) * attackB;

    const cleanFlux = rawFlux > 0.05 ? Math.min(1, rawFlux) : 0;
    this.flux = Math.max(cleanFlux, this.flux * 0.85);
    this.speaking = this.energy > 0.032;

    if (gated > 0.12 || cleanFlux > 0.18) {
      this.rippleImpulse = Math.min(1, this.rippleImpulse + gated * 0.25 + cleanFlux * 0.22);
    } else {
      this.rippleImpulse *= 0.9;
    }
  }

  decayToCalm(): void {
    this.speaking = false;
    this.energy *= 0.86;
    this.bass *= 0.86;
    this.flux *= 0.84;
    this.rippleImpulse *= 0.88;
  }

  reset(): void {
    this.speaking = false;
    this.energy = 0;
    this.bass = 0;
    this.flux = 0;
    this.rippleImpulse = 0;
  }

  read(): { energy: number; bass: number; flux: number; ripple: number; speaking: boolean } {
    return {
      energy: this.energy,
      bass: this.bass,
      flux: this.flux,
      ripple: this.rippleImpulse,
      speaking: this.speaking,
    };
  }
}

export const speechBus = new SpeechReactiveBus();
