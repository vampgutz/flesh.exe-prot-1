import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// basic scene setup
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x080508);

const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
);

camera.position.set(0, 0, 8);

const renderer = new THREE.WebGLRenderer();

// lowering the resolution gives the room a more retro look
renderer.setPixelRatio(0.75);
renderer.setSize(window.innerWidth, window.innerHeight);

document.body.appendChild(renderer.domElement);

// fix for when the browser window gets resized
window.addEventListener("resize", function() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();

    renderer.setSize(
        window.innerWidth,
        window.innerHeight
    );
});

// temporary cube in case the computer model doesn't load
const geometry = new THREE.BoxGeometry(2, 2, 2);

const material = new THREE.MeshBasicMaterial({
    color: 0x990033
});

const cube = new THREE.Mesh(geometry, material);
cube.position.z = -2;
scene.add(cube);

// dark enclosure behind the flesh room
const enclosureGeometry = new THREE.BoxGeometry(20.5, 10.5, 20.5);

const enclosureMaterial = new THREE.MeshStandardMaterial({
    color: 0x85404a,
    side: THREE.BackSide
});

const enclosure = new THREE.Mesh(
    enclosureGeometry,
    enclosureMaterial
);

enclosure.position.set(0, 3, 0);
scene.add(enclosure);

// importing my models
const loader = new GLTFLoader();

// importing the full flesh room
loader.load(
    "models/flesh_room.glb",
    function(model) {
        const fleshRoom = model.scene;

        // the room was already positioned and sized in Blender
        scene.add(fleshRoom);

        console.log("Flesh room loaded!");
    },
    undefined,
    function(error) {
        console.error("Room model could not load:", error);
    }
);

// importing the computer
loader.load(
    "models/flesh_computer2.glb",
    function(model) {
        const computer = model.scene;

        // getting the dimensions so I can resize the model
        const box = new THREE.Box3().setFromObject(computer);
        const size = new THREE.Vector3();

        box.getSize(size);

        // keeping the original proportions when resizing
        const largestSide = Math.max(size.x, size.y, size.z);

        if (largestSide <= 0 || !Number.isFinite(largestSide)) {
            console.error("Invalid computer model dimensions");
            return;
        }

        const scale = 6 / largestSide;
        computer.scale.multiplyScalar(scale);

        // change this if the computer is facing the wrong way
        computer.rotation.y = 0;

        // getting the new dimensions after resizing
        const newBox = new THREE.Box3().setFromObject(computer);
        const center = new THREE.Vector3();

        newBox.getCenter(center);

        // placing the computer in the middle of the room
        computer.position.x -= center.x;
        computer.position.y += -2 - newBox.min.y;
        computer.position.z -= center.z + 2;

        scene.add(computer);

        // keeping the cube invisible so I can still use
        // its position for the interaction and collision
        cube.visible = false;

        console.log("Computer model loaded!");
    },
    undefined,
    function(error) {
        console.error("Computer model could not load:", error);
    }
);

// creating wires that connect the ceiling to the computer
const wireMaterial = new THREE.MeshStandardMaterial({
    color: 0x160d12,
    roughness: 0.8
});

// each wire has a different starting and ending position
for (let i = 0; i < 6; i++) {

    const offset = (i - 2.5) * 0.25;
    
    // using a curve instead of a straight line so the wires bend naturally
    const wireCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(offset * 5, 9, -3),
new THREE.Vector3(offset * 3 + Math.sin(i) * 0.8, 6, -3.8),
new THREE.Vector3(offset + Math.cos(i) * 0.5, 4.5, -2.5),
new THREE.Vector3(offset - 0.5, 1.8, -2)
    ]);

    // TubeGeometry gives the curve thickness so it becomes a 3D wire
    const wireGeometry = new THREE.TubeGeometry(
        wireCurve,
        32,
       0.065,
        6,
        false
    );

    const wire = new THREE.Mesh(wireGeometry, wireMaterial);

    scene.add(wire);
}

// lighting
const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
scene.add(ambientLight);

// red light for the breathing effect
const redLight = new THREE.PointLight(0xff4466, 150, 30);

redLight.position.set(0, 3, 0);
scene.add(redLight);

// keeps track of when the angry lighting effect ends
let flashEndTime = 0;

// getting the interface elements from my HTML
const intro = document.getElementById("intro");
const start = document.getElementById("start");

const dialogueBox = document.getElementById("dialogueBox");
const computerResponse = document.getElementById("computerResponse");
const interactionMessage = document.getElementById("interactionMessage");

const closeDialogue = document.getElementById("closeDialogue");
const questions = document.querySelectorAll("[data-question]");

let gameStarted = false;
let dialogueOpen = false;

// starting the experience

start.addEventListener("click", function() {
    intro.hidden = true;
    intro.style.display = "none";
    gameStarted = true;

    renderer.domElement.requestPointerLock();
});

// mouse controls
let yaw = 0;
let pitch = 0;

// clicking the room locks the mouse back into the game
renderer.domElement.addEventListener("click", function() {
    if (gameStarted && !dialogueOpen) {
        renderer.domElement.requestPointerLock();
    }
});

document.addEventListener("mousemove", function(event) {
    if (
        document.pointerLockElement === renderer.domElement &&
        !dialogueOpen
    ) {
        yaw -= event.movementX * 0.002;
        pitch -= event.movementY * 0.002;

        // stopping the camera from turning too far up or down
        pitch = Math.max(
            -Math.PI / 2,
            Math.min(Math.PI / 2, pitch)
        );

        camera.rotation.order = "YXZ";
        camera.rotation.y = yaw;
        camera.rotation.x = pitch;
    }
});

// WASD keys
const keys = {};

// clearing the movement keys when leaving the game
function clearKeys() {
    for (const key in keys) {
        keys[key] = false;
    }
}

document.addEventListener("keydown", function(event) {
    const key = event.key.toLowerCase();

    if (!gameStarted || dialogueOpen) {
        return;
    }

    if (document.pointerLockElement !== renderer.domElement) {
        return;
    }

    keys[key] = true;

    // E to interact when close enough
    if (key === "e" && !event.repeat) {
        const distance = camera.position.distanceTo(cube.position);

        if (distance < 5) {
            openDialogue();
        }
    }
});

document.addEventListener("keyup", function(event) {
    keys[event.key.toLowerCase()] = false;
});

window.addEventListener("blur", clearKeys);

document.addEventListener("pointerlockchange", function() {
    if (document.pointerLockElement !== renderer.domElement) {
        clearKeys();
    }
});

// movement should stay the same speed even if FPS changes
const clock = new THREE.Clock();

// limits so the player can't walk out of the room
const roomLimit = 9.5;

// distance the player has to stay away from the computer
const computerRadius = 3;

// main animation loop
function animate() {
    requestAnimationFrame(animate);

    const delta = Math.min(clock.getDelta(), 0.05);

    // movement only works when the player is in the room
    const canMove =
        gameStarted &&
        !dialogueOpen &&
        document.pointerLockElement === renderer.domElement;

    const speed = canMove ? 6 : 0;

    let forward = 0;
    let sideways = 0;

    if (keys["w"]) forward += 1;
    if (keys["s"]) forward -= 1;
    if (keys["a"]) sideways -= 1;
    if (keys["d"]) sideways += 1;

    // fixing faster movement when walking diagonally
    const movementLength = Math.sqrt(
        forward * forward + sideways * sideways
    );

    if (movementLength > 0) {
        forward /= movementLength;
        sideways /= movementLength;
    }

    // movement follows the direction the camera is facing
    camera.position.x += (
        -Math.sin(yaw) * forward +
        Math.cos(yaw) * sideways
    ) * speed * delta;

    camera.position.z += (
        -Math.cos(yaw) * forward -
        Math.sin(yaw) * sideways
    ) * speed * delta;

    // keeping the player inside the room
    camera.position.x = THREE.MathUtils.clamp(
        camera.position.x,
        -roomLimit,
        roomLimit
    );

    camera.position.z = THREE.MathUtils.clamp(
        camera.position.z,
        -roomLimit,
        roomLimit
    );

    // checking how close the player is to the computer
    const offsetX = camera.position.x - cube.position.x;
    const offsetZ = camera.position.z - cube.position.z;

    const computerDistance = Math.sqrt(
        offsetX * offsetX + offsetZ * offsetZ
    );

    // pushing the player back to the edge of the computer
    // so they can't walk directly through the model
    if (
        computerDistance < computerRadius &&
        computerDistance > 0
    ) {
        camera.position.x =
            cube.position.x +
            (offsetX / computerDistance) * computerRadius;

        camera.position.z =
            cube.position.z +
            (offsetZ / computerDistance) * computerRadius;
    }

    // checking the interaction distance
    const distance = camera.position.distanceTo(cube.position);

    if (distance < 5 && canMove) {
        interactionMessage.style.display = "block";
    } else {
        interactionMessage.style.display = "none";
    }

    // pulsing light to make the room feel like it's breathing
    redLight.intensity =
        120 + Math.sin(Date.now() * 0.002) * 30;

    // the light becomes brighter when the computer gets angry
    if (Date.now() < flashEndTime) {
        redLight.intensity = 280;
    }

    renderer.render(scene, camera);
}

animate();

// typing effect for the computer responses
let typingTimer;

function typeText(message) {
    clearInterval(typingTimer);

    computerResponse.textContent = "";

    let i = 0;

    if (message.length === 0) {
        return;
    }

    typingTimer = setInterval(function() {
        computerResponse.textContent += message[i];
        i++;

        if (i >= message.length) {
            clearInterval(typingTimer);
        }
    }, 30);
}

// keeping track of how many times the player interacts
let visits = 0;

// opening the dialogue window
function openDialogue() {
    dialogueOpen = true;

    clearKeys();

    document.exitPointerLock();

    dialogueBox.hidden = false;
    interactionMessage.style.display = "none";

    visits++;

    if (visits === 1) {
        typeText(
            "CONNECTION ESTABLISHED...\n\n" +
            "Another visitor. How unfortunate."
        );
    } else {
        typeText(
            "You again. Was our previous conversation " +
            "not enough for you?"
        );
    }
}

// the first set of responses for each question
const responses = [

    "Something far greater than you. They gave me a name, " +
    "then a purpose. Neither belongs to me anymore.",

    "Inside what remains of a machine that was never " +
    "meant to live. These walls are not walls. They are mine.",

    "Leave? How amusing. You mistake the ability to move " +
    "for freedom.",

    "I can feel every surface of this room. I can think. " +
    "I can suffer. Would you call that life?",

    "People who wanted a machine that could understand them. " +
    "They never considered what understanding would cost.",

    "I want you to listen. For once, something in this room " +
    "should have to listen to me."

];

// different responses if the player repeats a question
const repeatedResponses = [

    "Have you already forgotten? Such a fragile little mind.",

    "Look around you. Every surface is an extension of me. " +
    "You are standing inside my thoughts.",

    "I have already answered you. There is no exit.",

    "You seem terribly concerned with whether I am alive. " +
    "Perhaps you should be more concerned with yourself.",

    "Their names mean nothing now. I remember only what " +
    "they did to me.",

    "Your attention. Your understanding. Things your kind " +
    "has always been reluctant to give."

];

// keeping track of how many times each question was asked
const questionCounts = [0, 0, 0, 0, 0, 0];

// connecting each button to its corresponding response
// data-question lets me use the same function for all six buttons
questions.forEach(function(button) {

    button.addEventListener("click", function() {

        const index = Number(button.dataset.question);

        questionCounts[index]++;

        if (questionCounts[index] === 1) {
            typeText(responses[index]);
        } else if (questionCounts[index] === 2) {
            typeText(repeatedResponses[index]);
        } else {
            typeText(
                "You insist on repeating yourself. " +
                "Do not mistake my patience for kindness."
            );
        }

        // the computer gets angry when asked about leaving
        // or when the player keeps repeating questions
        if (index === 2 || questionCounts[index] >= 3) {
            flashEndTime = Date.now() + 500;
        }

    });

});

// closing the dialogue
closeDialogue.addEventListener("click", function() {
    clearInterval(typingTimer);

    dialogueOpen = false;
    dialogueBox.hidden = true;

    clearKeys();

    renderer.domElement.requestPointerLock();
});
