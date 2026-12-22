// Pet Simulator where you use your hands to pet, feed, and clean a pet.

let video;
let handPose;
let hands = [];

// Pet move values
let petX = 320;
let petY = 390;
let petTargetX = 320;
let petTargetY = 390;
let petSpeed = 0.02;
let nextWalkTime = 0;

// Pet grow values
let petScale = 0.55;
let maxPetScale = 999; //1.25
let growthPerMeal = 0.08;

// Pet interaction values
let petting = false;
let feeding = false;
let happy = false;
let hearts = [];
let foodCount = 0;

let tongueUntil = 0;

// Food
let foodX = 75;
let foodY = 120;
let foodSpawnX = 75;
let foodSpawnY = 120;
let foodHeld = false;
let foodAvailable = true;
let nextFoodSpawnTime = 0;
let foodMovedAway = false;

// Sponge
let spongeX = 565;
let spongeY = 120;
let spongeSpawnX = 565;
let spongeSpawnY = 120;
let spongeHeld = false;
let spongeMovedAway = false;

// Dirty
let petDirty = false;
let nextDirtTime = 0;

// Hand tracking values
let fingerX = 0;
let fingerY = 0;
let thumbX = 0;
let thumbY = 0;
let grabX = 0;
let grabY = 0;
let pinching = false;
let previousPinching = false;

// Finger wag detection
let previousFingerX = null;
let previousFingerDirection = 0;
let lastWagTime = 0;
let wagCount = 0;
let wagUntil = 0;
let fingerWagging = false;
let happyUntil = 0;

async function setup() {
  createCanvas(640, 480);

  // Webcam
  video = createCapture(VIDEO);
  video.size(640, 480);
  video.hide();

  console.log("ml5 version:", ml5.version);

  handPose = await ml5.handPose();

  // Detect hands
  handPose.detectStart(video, gotHands);

  // Start first time the pet gets dirty
  scheduleNextDirt();
}

function draw() {
  background(240, 235, 255);

  // Mirror webcam image to make it easier
  push();
  translate(width, 0);
  scale(-1, 1);
  image(video, 0, 0, width, height);
  pop();

  // Pastel overlay
  fill(240, 235, 255, 130);
  noStroke();
  //rect(0, 0, width, height);

  // Reset interactions
  petting = false;
  feeding = millis() < tongueUntil;
  happy = millis() < happyUntil;

  // Read hand tracking and mirror coordinates
  if (hands.length > 0) {
    let hand = hands[0];

    fingerX = width - hand.index_finger_tip.x;
    fingerY = hand.index_finger_tip.y;

    thumbX = width - hand.thumb_tip.x;
    thumbY = hand.thumb_tip.y;

    // Detect pinch using thumb and index
    let pinchDistance = dist(fingerX, fingerY, thumbX, thumbY);
    pinching = pinchDistance < 35;

    // Midpoint is grab point
    grabX = (fingerX + thumbX) / 2;
    grabY = (fingerY + thumbY) / 2;

    // Detect wag finger movement
    detectFingerWag();
  } else {
    pinching = false;
    fingerWagging = false;
  }

  if (hands.length > 0) {
    fingerWagging = millis() < wagUntil;
  }

  // Move pet around
  movePet();
  // Check if pet dirty
  checkDirtTimer();
  // Handle grabbing, moving, feeding, and cleaning
  handleObjects();

  // Pet only when the finger is wagging over the pet
  if (hands.length > 0 && fingerWagging && !foodHeld && !spongeHeld) {
    let distanceToPet = dist(fingerX, fingerY, petX, petY);

    if (distanceToPet < 85 * petScale) {
      petting = true; // only pet on top of pet
    }
  }

  
  drawBackground();
  drawPet();

  // only one food should be on scene at a time
  if (foodAvailable) {
    drawFood();
  }
  drawSponge();
  drawHearts();
  drawInstructions();

  // Draw finger tip markers
  if (hands.length > 0) {
    drawFingerMarkers();
  }

  // Save pinch state
  previousPinching = pinching;
}

// Draw circles on the thumb and index fingertips
// Blue when finger is wagging,
// green when pinching,
// pink otherwise
function drawFingerMarkers() {
  if (fingerWagging) { // blue
    fill(80, 160, 255, 220);
    stroke(30, 90, 200);
  } else if (pinching) { // green
    fill(80, 230, 120, 220);
    stroke(20, 150, 70);
  } else { // pink
    fill(255, 130, 180, 220);
    stroke(180, 60, 120);
  }
  strokeWeight(2);

  // Index finger tip marker
  circle(fingerX, fingerY, 22);
  // Thumb finger tip marker
  circle(thumbX, thumbY, 22);

  noStroke();
  fill(255);
  circle(fingerX, fingerY, 6);
  circle(thumbX, thumbY, 6);
}

// Make the pet randomly walk in bottom area
function movePet() {
  if (millis() > nextWalkTime) {
    petTargetX = random(100, width - 100);
    petTargetY = random(375, 405);

    nextWalkTime = millis() + random(2000, 4000);
  }

  // Smooth movement
  petX = lerp(petX, petTargetX, petSpeed);
  petY = lerp(petY, petTargetY, petSpeed);
  // Keep pet inside bottom section
  petX = constrain(petX, 75, width - 75);
  petY = constrain(petY, 370, 410);
}

// Handle grabbing, dragging, feeding, and cleaning
// If tracking is lost, keep held objects where they were
function handleObjects() {
  if (hands.length === 0) {
    return;
  }

  // Grab food
  if (foodAvailable && !foodHeld && !spongeHeld && pinching && dist(grabX, grabY, foodX, foodY) < 85) {
    foodHeld = true;
    foodMovedAway = false;
  }

  // Grab sponge
  if (!spongeHeld && !foodHeld && pinching && dist(grabX, grabY, spongeX, spongeY) < 85) {
    spongeHeld = true;
    spongeMovedAway = false;
  }

  // Held objects follow pinch point
  if (foodHeld) {
    foodX = grabX;
    foodY = grabY;

    if (!isInFoodCorner(foodX, foodY)) {
      foodMovedAway = true;
    }
    // Return after carrying it away and bringing it back
    if (foodMovedAway && isInFoodCorner(grabX, grabY)) {
      foodHeld = false;
      foodMovedAway = false;
      foodX = foodSpawnX;
      foodY = foodSpawnY;
    }
  }

  if (spongeHeld) {
    spongeX = grabX;
    spongeY = grabY;

    if (!isInSpongeCorner(spongeX, spongeY)) {
      spongeMovedAway = true;
    }

    // Return after carrying it away and bringing it back
    if (spongeMovedAway && isInSpongeCorner(grabX, grabY)) {
      spongeHeld = false;
      spongeMovedAway = false;
      spongeX = spongeSpawnX;
      spongeY = spongeSpawnY;
    }
  }

  // Feed pet while food is attached and moved over it
  if (foodHeld) {
    let distanceToPet = dist(foodX, foodY, petX, petY - 15);

    if (distanceToPet < 90 * petScale) {
      foodHeld = false;
      foodMovedAway = false;
      foodAvailable = false;
      foodCount++;

      // Pet gets larger (can be limited)
      petScale = min(petScale + growthPerMeal, maxPetScale);
      // Tongue lick
      tongueUntil = millis() + 900;
      // Create hearts
      createHearts(8);
      // Respawn food
      nextFoodSpawnTime = millis() + 1500;
    }
  }

  // Clean pet while sponge is attached and moved over it
  if (spongeHeld && petDirty) {
    let distanceToPet = dist(spongeX, spongeY, petX, petY);

    if (distanceToPet < 90 * petScale) {
      spongeHeld = false;
      spongeMovedAway = false;
      petDirty = false;
      createHearts(5);

      // Return sponge
      spongeX = spongeSpawnX;
      spongeY = spongeSpawnY;
      // Schedule next time pet gets dirty
      scheduleNextDirt();
    }
  }

  // Respawn food after feeding
  if (!foodAvailable && millis() > nextFoodSpawnTime) {
    foodX = foodSpawnX;
    foodY = foodSpawnY;
    foodAvailable = true;
  }
}

// Check whether an object is back in its starting corner
function isInFoodCorner(x, y) {
  return x >= 15 && x <= 135 && y >= 70 && y <= 170;
}

function isInSpongeCorner(x, y) {
  return x >= 505 && x <= 625 && y >= 70 && y <= 170;
}

// Create floating hearts (used outside tutorial)
function createHearts(amount) {
  for (let i = 0; i < amount; i++) {
    hearts.push({
      x: petX + random(-35, 35),
      y: petY - 60,
      life: 70
    });
  }
}

// Schedule random time for pet to become dirty (15–30 seconds)
function scheduleNextDirt() {
  nextDirtTime = millis() + random(15000, 30000);
}

// Make pet dirty when timer is done
function checkDirtTimer() {
  if (!petDirty && millis() > nextDirtTime) {
    petDirty = true;
  }
}

// Detect quick left-right finger wagging (for petting)
function detectFingerWag() {
  if (previousFingerX !== null) {
    let movement = fingerX - previousFingerX;
    let direction = 0;

    if (movement > 8) {
      direction = 1;
    } else if (movement < -8) {
      direction = -1;
    }

    if (direction !== 0 && previousFingerDirection !== 0 && direction !== previousFingerDirection) {
      wagUntil = millis() + 400;

      // Only count wag if the finger is over the pet
      let distanceToPet = dist(fingerX, fingerY, petX, petY);

      if (distanceToPet < 85 * petScale) {
        if (millis() - lastWagTime < 900) {
          wagCount++;
        } else {
          wagCount = 1;
        }
        lastWagTime = millis();

        // Several quick wags over the pet make it happy
        if (wagCount >= 3) {
          happyUntil = millis() + 2500;
          createHearts(4);
          wagCount = 0;
        }
      } else {
        wagCount = 0;
      }
    }

    if (direction !== 0) {
      previousFingerDirection = direction;
    }
  }

  previousFingerX = fingerX;
}

// Draw background and object areas
function drawBackground() {
  noStroke();

  // Shorter bottom ground
  fill(210, 230, 200, 220);
  rect(0, 350, width, 130);

  // Grass 
  fill(150, 190, 130);
  for (let i = 0; i < width; i += 40) {
    ellipse(i, 355, 25, 10);
  }

  // Food corner
  fill(255, 255, 255, 190);
  rect(15, 70, 120, 100, 20);

  fill(90, 70, 120);
  //fill(173, 19, 155);
  textAlign(CENTER);
  textSize(13);
  text("FOOD", 75, 88);

  // Food count below food box
  fill(90, 70, 120);
  fill(255, 190, 210);
  textSize(13);
  text("Food given: " + foodCount, 75, 190);

  // Sponge corner
  fill(255, 255, 255, 190);
  rect(505, 70, 120, 100, 20);

  fill(90, 70, 120);
  text("SPONGE", 565, 88);
}

// Draw the virtual pet
function drawPet() {
  push();
  translate(petX, petY);
  scale(petScale);

  // Walking bounce
  let bounce = sin(frameCount * 0.12) * 3;
  translate(0, bounce);

  noStroke();

  // Bunny ears
  fill(255);
  ellipse(-25, -48, 22, 48);
  ellipse(25, -48, 22, 48);

  // Inner ears
  fill(255, 190, 210);
  ellipse(-25, -48, 10, 30);
  ellipse(25, -48, 10, 30);

  // Round white bunny body/head
  fill(255);
  circle(0, 0, 90);

  // Dirt spots
  if (petDirty) {
    fill(120, 95, 80, 190);
    circle(-25, -18, 13);
    circle(22, 18, 15);
    circle(-10, 25, 10);
  }

  // Eyes
  fill(60, 45, 75);

  if (petting || feeding || happy) {
    stroke(60, 45, 75);
    strokeWeight(3);
    noFill();
    arc(-25, -1, 15, 10, PI, TWO_PI);
    arc(25, -1, 15, 10, PI, TWO_PI);
    noStroke();
  } else {
    circle(-25, -1, 15);
    circle(25, -1, 15);
  }

  // Cheeks
  fill(255, 170, 195, 200);
  ellipse(-27, 10, 14, 9);
  ellipse(27, 10, 14, 9);

  // Nose
  fill(255, 150, 180);
  triangle(-4, 8, 4, 8, 0, 13);

  // Mouth
  noFill();
  stroke(60, 45, 75);
  strokeWeight(2);
  line(0, 13, 0, 17);
  arc(-4, 17, 8, 6, 0, PI);
  arc(4, 17, 8, 6, 0, PI);

  // Tongue when eating
  if (feeding) {
    noStroke();
    fill(255, 100, 160);
    ellipse(0, 24, 9, 12);
  }

  // Music notes when happy
  if (happy) {
    noStroke();
    fill(255, 190, 60);
    textSize(22);
    text("♪", -48, -35);
    text("♪", 48, -35);
  }

  pop();
}

// Draw food
function drawFood() {
  push();
  translate(foodX, foodY);

  // Highlight when grabbed
  if (foodHeld) {
    noFill();
    stroke(255, 230, 70);
    strokeWeight(4);
    ellipse(0, 0, 48, 48);
  }

  noStroke();

  // Orange food body
  fill(255, 150, 40);
  ellipse(0, 3, 20, 32);

  // Green leaves
  fill(70, 180, 80);
  triangle(-10, -20, 10, -20, 0, -10);

  pop();
}

// Draw sponge
function drawSponge() {
  push();
  translate(spongeX, spongeY);

  // Highlight outline when grabbed
  if (spongeHeld) {
    noFill();
    stroke(255, 230, 70);
    strokeWeight(4);
    rectMode(CENTER);
    rect(0, 0, 52, 45, 12);
  }

  // Sponge body
  noStroke();
  fill(255, 220, 80);
  rectMode(CENTER);
  rect(0, 0, 38, 32, 8);

  // Holes
  fill(255, 240, 150);
  circle(8, 5, 10);
  circle(-12, 7, 7);
  circle(12, -8, 7);
  circle(-4, -5, 7);

  rectMode(CORNER);
  pop();
}

// Draw floating hearts
function drawHearts() {
  textAlign(CENTER);

  for (let i = hearts.length - 1; i >= 0; i--) {
    let h = hearts[i];

    fill(255, 100, 160, map(h.life, 0, 70, 0, 255));
    noStroke();
    textSize(24);
    text("♥", h.x, h.y);

    h.y -= 1;
    h.life--;

    if (h.life <= 0) {
      hearts.splice(i, 1);
    }
  }
}

// Draw instructions
function drawInstructions() {
  fill(70, 50, 100);
  fill(255, 190, 210);
  textAlign(CENTER);

  textSize(22);
  text("Touchless Pet Care", width / 2, 30);

  textSize(14);

  if (foodHeld) {
    text("Move food to your pet, then return it to the food corner!", width / 2, 55);
  } else if (spongeHeld) {
    text("Move sponge over your pet, then return it to the sponge corner!", width / 2, 55);
  } else if (petDirty) {
    text("Your pet is dirty! Pinch the sponge to clean it.", width / 2, 55);
  } else if (feeding) {
    text("Yummy! Your pet is eating!", width / 2, 55);
  } else if (happy) {
    text("Your pet loves your finger wags!", width / 2, 55);
  } else if (petting) {
    text("Your pet loves being petted!", width / 2, 55);
  } else {
    text("Pinch over the food or sponge to grab it", width / 2, 55);
  }
}

// HandPose callback
function gotHands(results) {
  hands = results;
}