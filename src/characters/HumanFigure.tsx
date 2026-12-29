import React from 'react';
import { Human, type HumanProps } from '../humans/Human';
import type { Role } from './archetypes';

export interface FigureProps extends Omit<HumanProps, 'who' | 'outfit'> { as: Role }
/** One person from the registry. Arjun, the hospital staff, his family and the street all come through here. */
export const HumanFigure: React.FC<FigureProps> = ({ as, stoop, scale, ...rest }) => <Human who={as.who} outfit={as.outfit} stoop={stoop ?? as.stoop} scale={scale ?? as.scale} {...rest} />;
