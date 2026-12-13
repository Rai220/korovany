import * as THREE from 'three';
import { Avatar } from './avatar.js';
import { Character } from './game/character.js';
import * as rig from './rig.js';
import { twoBoneIK, setWorldQuaternion } from './game/ik.js';
import { GESTURES } from './gestures.js';
window.THREE = THREE;
window.RizziRig = { Avatar, Character, rig, twoBoneIK, setWorldQuaternion, GESTURES };
