+++
title = "Go Game Engine"
description = "A 2D engine that gives flat sprites depth with moving lights, normal maps and adjustable falloff."
date = 2024-05-04
lastmod = 2026-12-16
status = "Experiment"
featured = true
technologies = ["Go", "OpenGL", "GLSL"]
repository = "https://github.com/R-Mckenzie/go-engine"
+++

## Problem

A painted highlight stays in place when a lamp moves. How can a flat sprite respond to a light passing overhead?

## Approach

A normal map stores the direction each part of a sprite faces. The shader can then brighten the side facing the lamp while leaving the other side in shade. The [lighting demo](https://github.com/R-Mckenzie/go-engine#lighting-demo) shows the effect.

## Technical decisions

The [renderer](https://github.com/R-Mckenzie/go-engine/blob/da629fa/engine/renderer.go) groups draw requests by image and collects lights for the scene. Each light has a position, a colour, an intensity and three coefficients that control how quickly it fades with distance.

## Challenges

The light and sprite have to agree on where the top of the screen is. The light position calculation flips the vertical coordinate using the screen height.

## Lessons learned

The renderer sends a fixed number of light slots to the shader. Clearing unused slots matters as much as filling the active ones, especially when a scene loses a light between frames.

## Next steps

One way to check the coordinate conversion would be to move a lamp around all four corners of a sprite and repeat the test with a moving camera.
