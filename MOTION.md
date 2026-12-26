# Background movement classification

Use the optional `./motion` export with a compatible model. The caller selects the pose features, time units are milliseconds and input order must match the model channels.

```js
import {createMotionEngine} from './src/motion.mjs';
const engine = createMotionEngine(model, handlePrediction, handleError);
engine.sample(performance.now(), values, completedRepId); // omit ID between events
// Call engine.reset() on recalibration and engine.close() on teardown.
```

Serve the module from the application origin over HTTPS. One module worker resamples a bounded rolling buffer, summarizes each channel (minimum, maximum, mean and population standard deviation) for a forest and runs dilated causal convolutions for a TCN. Periodic results have no ID. Passing an event ID forces a prediction or an insufficient-tracking result for that event. A reset discards the window. Sample inputs must be finite. Scores are model outputs and are not calibrated probabilities.

The pushup-counter repository includes an example model, feature adapter and training scripts. Forest nodes use feature index, split, left index and right index, or a nested class distribution at leaves. Each temporal layer concatenates the current and delayed rows, zero pads on the left and applies tanh. The head uses temporal mean pooling and softmax. The worker does not make scoring decisions or upload samples. Keep pose acquisition and app scoring independent so worker errors cannot stop the interaction.
