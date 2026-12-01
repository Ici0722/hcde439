
// Store the chinchilla image.
let chinchilla;

// Store the potentiometer reading.
let potValue = 512;

// Store the current color mode.
let colorMode = 0;

// Store the physical LED state.
let ledOn = false;

// Store the serial writer.
let writer;

// Track whether Arduino is connected.
let connected = false;

// Store the animated brightness level.
let smoothBrightness = 0.6;

// Define the names of the four color modes.
const colorNames = ["Vanilla", "Dream", "Ocean", "Peach"];

// Define the hue rotation for each color mode.
const hues = [0, 230, 135, -50];

// Load the image before initializing the canvas.
function preload() {

  // Load the chinchilla nightlight image.
  chinchilla = loadImage("chinchilla.png");
}

// Initialize the webpage and canvas.
function setup() {

  // Create a canvas for the nightlight.
  let canvas = createCanvas(760, 570);

  // Place the canvas inside the HTML container.
  canvas.parent("canvas-container");

  // Register a mouse interaction on the canvas.
  canvas.mousePressed(toggleLight);

  // Draw images from their center position.
  imageMode(CENTER);

  // Set the animation frame rate.
  frameRate(60);

  // Connect the HTML button to the serial function.
  document.getElementById("connectButton")
    .addEventListener("click", connectArduino);
}

// Continuously update the nightlight.
function draw() {
  // Draw a dark background.
  background(5, 7, 12);

  // Convert the analog reading into a brightness multiplier.
  let targetBrightness = map(potValue, 0, 1023, 0.08, 1.25);

  // Gradually transition toward the target brightness.
  smoothBrightness = lerp(smoothBrightness, targetBrightness, 0.08);

  // Create a subtle breathing light effect.
  let breathing = sin(frameCount * 0.035) * 0.025;

  // Combine the animated and sensor-controlled brightness.
  let glow = constrain(smoothBrightness + breathing, 0, 1.4);

  // Calculate the image width while preserving its proportions.
  let imageWidth = min(width, height * chinchilla.width / chinchilla.height);

  // Calculate the image height using its original aspect ratio.
  let imageHeight = imageWidth * chinchilla.height / chinchilla.width;

  // Check whether the mouse is near the chinchilla.
  let hovering = dist(mouseX, mouseY, width / 2, height / 2) < 190;

  // Slightly enlarge the image when the mouse hovers over it.
  let scaleAmount = hovering ? 1.025 : 1;

  // Save the current drawing context.
  drawingContext.save();

  // Apply brightness, hue rotation, and saturation filters.
  drawingContext.filter = `brightness(${glow}) hue-rotate(${hues[colorMode]}deg) saturate(1.3)`;

  // Draw the chinchilla in the center of the canvas.
  image(
    chinchilla,
    width / 2,
    height / 2,
    imageWidth * scaleAmount,
    imageHeight * scaleAmount
  );

  // Restore the original drawing context.
  drawingContext.restore();

  // Convert the sensor reading into a percentage.
  let percentage = round(map(potValue, 0, 1023, 0, 100));

  // Determine the physical LED status.
  let lightStatus = ledOn ? "LED ON" : "LED OFF";

  // Display the current color, brightness, and LED state.
  document.getElementById("readout").textContent =
    `${colorNames[colorMode]} · ${percentage}% · ${lightStatus}`;
}

// Connect the webpage to Arduino using WebSerial.
async function connectArduino() {

  // Check whether the browser supports WebSerial.
  if (!("serial" in navigator)) {

    // Display a message if WebSerial is unavailable.
    document.getElementById("status").textContent =
      "Please open this page in Chrome or Edge.";

    // Stop the connection function.
    return;
  }

  // Store the connection button.
  const button = document.getElementById("connectButton");

  // Prevent multiple connection attempts.
  button.disabled = true;

  // Store the serial port.
  let port;

  // Store the serial reader.
  let reader;

  // Attempt to open the serial connection.
  try {

    // Ask the user to select an Arduino serial port.
    port = await navigator.serial.requestPort();

    // Open the port using the Arduino baud rate.
    await port.open({ baudRate: 9600 });

    // Create a writer for outgoing commands.
    writer = port.writable.getWriter();

    // Create a reader for incoming sensor data.
    reader = port.readable.getReader();

    // Create a decoder for incoming bytes.
    const decoder = new TextDecoder();

    // Store incomplete serial messages.
    let buffer = "";

    // Indicate that the port is waiting for sensor data.
    document.getElementById("status").textContent =
      "Waiting for Arduino data...";

    // Continuously read incoming serial data.
    while (true) {

      // Read the next available data chunk.
      const { value, done } = await reader.read();

      // Stop reading when the connection closes.
      if (done) break;

      // Convert incoming bytes into text.
      buffer += decoder.decode(value, { stream: true });

      // Separate complete messages using line breaks.
      let lines = buffer.split("\n");

      // Preserve the last incomplete message.
      buffer = lines.pop();

      // Process each complete serial message.
      for (let line of lines) {

        // Parse the incoming sensor values.
        readSensorData(line);
      }
    }

  // Handle connection errors.
  } catch (error) {

    // Print the error for debugging.
    console.error(error);

  // Reset the connection when serial communication ends.
  } finally {

    // Mark Arduino as disconnected.
    connected = false;

    // Reset the displayed LED state.
    ledOn = false;

    // Release the serial reader if it exists.
    if (reader) reader.releaseLock();

    // Release the serial writer if it exists.
    if (writer) writer.releaseLock();

    // Remove the old writer reference.
    writer = undefined;

    // Close the serial port if it is still open.
    if (port && (port.readable || port.writable)) {

      // Attempt to close the serial connection.
      await port.close().catch(console.error);
    }

    // Allow another connection attempt.
    button.disabled = false;

    // Restore the connection button label.
    button.textContent = "Connect Arduino";

    // Display the disconnected status.
    document.getElementById("status").textContent =
      "Arduino not connected";
  }
}

// Process data received from Arduino.
function readSensorData(line) {

  // Remove whitespace and split the message at the comma.
  let values = line.trim().split(",");

  // Check that the message contains two values.
  if (values.length !== 2) return;

  // Convert the first value into a potentiometer reading.
  let newPot = Number(values[0]);

  // Convert the second value into a color mode.
  let newMode = Number(values[1]);

  // Reject invalid sensor values.
  if (!Number.isInteger(newPot) || newPot < 0 || newPot > 1023) return;

  // Reject invalid color modes.
  if (!Number.isInteger(newMode) || newMode < 0 || newMode > 3) return;

  // Mark the serial connection as active.
  connected = true;

  // Update the connection button.
  document.getElementById("connectButton").textContent = "Connected";

  // Display the connection status.
  document.getElementById("status").textContent = "Arduino connected";

  // Update the potentiometer reading.
  potValue = newPot;

  // Check whether Arduino selected a different color.
  if (newMode !== colorMode) {

    // Update the virtual nightlight color.
    colorMode = newMode;

    // Synchronize the physical LED if it is on.
    if (ledOn) sendColor();
  }
}

// Toggle the physical LED when the chinchilla is clicked.
function toggleLight() {

  // Check whether the click is inside the chinchilla area.
  if (dist(mouseX, mouseY, width / 2, height / 2) > 190) return;

  // Check whether Arduino is connected.
  if (!connected) {

    // Remind the user to connect Arduino first.
    document.getElementById("status").textContent =
      "Connect Arduino to activate the physical light.";

    // Stop the function until Arduino is connected.
    return;
  }

  // Reverse the current LED state.
  ledOn = !ledOn;

  // Send the updated state to Arduino.
  sendColor();
}

// Send the selected LED command to Arduino.
async function sendColor() {

  // Check whether the serial writer is available.
  if (!writer || !connected) return;

  // Select zero for off or one through four for a color.
  let command = ledOn ? String(colorMode + 1) : "0";

  // Convert the command into serial bytes.
  let data = new TextEncoder().encode(command);

  // Attempt to send the command.
  try {

    // Write the command to Arduino.
    await writer.write(data);

  // Handle serial writing errors.
  } catch (error) {

    // Print the error for debugging.
    console.error(error);
  }
}
