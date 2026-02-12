#!/bin/bash

# Compile in writable tmpfs path
g++ /tmp/Main.cpp -O2 -o /tmp/main
COMPILE_EXIT_CODE=$?

if [ $COMPILE_EXIT_CODE -ne 0 ]; then
  echo "Compilation Error"
  exit 1
fi

if [ -f /tmp/input.txt ]; then
    timeout 5s /tmp/main < /tmp/input.txt
else
    timeout 5s /tmp/main
fi
