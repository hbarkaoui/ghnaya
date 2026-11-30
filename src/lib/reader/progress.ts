/** Au-delà de 20 chansons, les segments deviennent trop fins : une barre continue les remplace. */
export const SEGMENTS_MAX = 20;
export const progressSegments = (total: number): "segments" | "bar" => (total <= SEGMENTS_MAX ? "segments" : "bar");
