# firing-order

Four see-through engines in the browser: 2, 4, 8 and 12 cylinders. No audio files. Built by Claude Opus 5.6.

Try it: https://neun0mad.github.io/firing-order/

Hold the button (or the space bar) for gas. Drag to look around.

How the sound works (`engine.js`, class `EngineSound`): each cylinder releases a pressure pulse when its exhaust valve opens. The pulse travels down that bank's pipe, a delay line that reflects at the open end, and what leaves the pipe is what you hear. It is a simplified model, not a full gas simulation.

The engines differ only in the `ENGINES` list at the top of `engine.js`: cylinder positions, firing order, pipe length, idle and redline.

3D is drawn with [three.js](https://threejs.org), loaded from a CDN.
