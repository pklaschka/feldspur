#!/bin/bash
cd "$(dirname "$0")" && cat part_head.js part_scene.js part_rest.js part_r2.js part_r4.js part_r5.js part_end.js > mock.js
