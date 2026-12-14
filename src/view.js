import * as THREE from 'three';

// The opening view, from the figure's back-left: the vantage of the wallpaper
// photograph, with the shrine on the left and the figure on the right.
export const HOME_VIEW = { target: new THREE.Vector3(0, 2.0, -3.2), yaw: -0.7, pitch: 0.16, dist: 7.4 };
export const HOME_CAM = new THREE.Vector3(
  HOME_VIEW.target.x + Math.sin(HOME_VIEW.yaw) * Math.cos(HOME_VIEW.pitch) * HOME_VIEW.dist,
  HOME_VIEW.target.y + Math.sin(HOME_VIEW.pitch) * HOME_VIEW.dist,
  HOME_VIEW.target.z + Math.cos(HOME_VIEW.yaw) * Math.cos(HOME_VIEW.pitch) * HOME_VIEW.dist
);
