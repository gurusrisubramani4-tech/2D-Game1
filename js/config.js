
export const CONFIG = {
  cycleSeconds: 720,
  maxHealth: 3,
  rotationStep: 5,
  minAngle: -85,
  maxAngle: 85,

  levels: [
    {
      id: 1,
      name: "FIRST LIGHT",
      subtitle: "CRYOGENIC TRAINING VAULT",
      duration: 150,
      collectorSpeed: 0.22,
      hazardPeriod: 0,
      requiredTrack: 0,
      targetAngle: 35
    },
    {
      id: 2,
      name: "FROST LINE",
      subtitle: "DUAL-RAIL STORAGE VAULT",
      duration: 180,
      collectorSpeed: 0.48,
      hazardPeriod: 11,
      requiredTrack: 1,
      targetAngle: 55
    }
  ],

  storageKey: "cryo-heliostat-final-v3"
};
