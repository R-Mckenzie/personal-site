+++
title = "What happens when a light goes out?"
date = 2026-12-16T09:00:00Z
description = "How a Go renderer clears unused shader inputs when the number of lights changes between frames."
categories = ["Experiments"]
tags = ["Go", "Graphics"]
toc = true
+++

Imagine a room with two lamps. Switch one off. On the next frame, the renderer has one light to send to the shader. What happens to the second lamp’s colour?

## Two places to look

In the [Go Game Engine]({{< relref "/projects/go-engine" >}}), the list of lights starts empty each time a scene begins. That resets the Go slice. The shader program has a separate set of values, called uniforms, which can survive between draws.

## Filling the gaps

The [upload loop](https://github.com/R-Mckenzie/go-engine/blob/da629fa/engine/renderer.go#L92-L115) visits all 15 slots. Here’s a simplified version for colour alone.

```go
var colours [15][4]float32
for i := range colours {
    if i < len(lights) {
        colours[i] = lights[i].Colour
    }
}
```

Go initialises each component to zero. With one lamp on, the first entry gets its colour and intensity. Upload the whole array and the second slot gets four zeroes, even if it held a bright red light a frame ago.

## Checking the boundary

A still image tells only half the story. A useful test draws two frames with the same camera, first with a red and a blue lamp, then with just the blue one. Inspect the uploaded values for the second draw. The red contribution should disappear without moving the blue lamp.
