+++
title = "Meal Planner"
description = "A weekly meal plan built around saved recipes. Move dinner to another day and the recipe stays attached."
date = 2024-09-09
lastmod = 2026-12-16
status = "Experiment"
featured = true
technologies = ["Go", "templ", "PostgreSQL"]
repository = "https://github.com/R-Mckenzie/meal-planner"
+++

## Problem

A recipe can turn up twice in one week. If both entries point to the same soup recipe, which one should move when Tuesday’s plans change?

## Approach

The planner gives each scheduled meal its own identity. Both servings can share the recipe while keeping separate dates.

## Technical decisions

The [meal service](https://github.com/R-Mckenzie/meal-planner/blob/ce1d981/internal/services/meals.go) uses one form for adding and moving meals. A meal ID of `-1` asks the store to create an entry. An existing ID tells it which date to update. The handler returns a rendered fragment with the saved IDs.

## Challenges

The form sends separate lists of meal IDs, recipe IDs and names. Omitting one field can shift the pairings or leave a row incomplete.

## Lessons learned

Returning the assigned ID in the fragment matters. Without it, the next edit could look like a second request to create the same meal.

## Next steps

A useful regression test would schedule soup twice, move one entry and check that the other keeps its original date.
