import React from 'react';
import { Ambulance as AmbulanceModel, AutoRickshaw, CommuterBike as BikeModel, CommuterScooter as ScooterModel, CompactSedan } from './vehicles';
import type { AmbulanceProps, AutoRickshawProps, CommuterBikeProps, CommuterScooterProps, CompactSedanProps } from './vehicles';

/**
 * Names the street and life-stage scenes use for the vehicles in `./vehicles`.
 * All of them stand on y = 0 with the nose towards +Z and take the same props as the full models.
 */
export const AutoRickshawGJ05: React.FC<AutoRickshawProps> = (p) => <AutoRickshaw platePrefix="GJ 05" {...p} />;
export const CommuterScooter: React.FC<CommuterScooterProps> = (p) => <ScooterModel {...p} />;
export const CommuterBike: React.FC<CommuterBikeProps> = (p) => <BikeModel {...p} />;
export const ParkedSedan: React.FC<CompactSedanProps> = (p) => <CompactSedan {...p} />;
export const Ambulance: React.FC<AmbulanceProps> = (p) => <AmbulanceModel {...p} />;
/** Kept for older scenes. */
export const HospitalAmbulance = Ambulance;
export { VehiclesEnvProvider } from './vehicles';
