#!/bin/bash

if [ -f /tmp/input.txt ]; then
    timeout 5s python3 /tmp/Main.py < /tmp/input.txt
else
    timeout 5s python3 /tmp/Main.py
fi
