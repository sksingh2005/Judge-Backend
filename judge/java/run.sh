#!/bin/bash

# Compile to writable tmpfs path
javac -d /tmp /tmp/Main.java
COMPILE_EXIT_CODE=$?

if [ $COMPILE_EXIT_CODE -ne 0 ]; then
  echo "Compilation Error"
  exit 1
fi

if [ -f /tmp/input.txt ]; then
    timeout 5s java -cp /tmp Main < /tmp/input.txt
else
    timeout 5s java -cp /tmp Main
fi
