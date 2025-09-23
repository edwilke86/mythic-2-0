/** @module chat */

import { localize, makeUIError } from "./common.js";

/**
 * Add event listeners to chat messages.
 *
 * @param {jQuery.fn} html - The HTML hook.
 */
export function addChatListeners(html) {
  html.on("click", ".scatter", onScatter);
  html.on("click", ".special-rule-dmg", onSpecial);
  html.find(".special-damage-location").on("click", async function (event) {
    event.preventDefault();
    const location = $(this).data("location");
    const damage = $(this).data("damage");

    // Lookup the special effect (implement this function somewhere accessible)
    const effect = getSpecialDamageEffect(location, damage);
3
    ChatMessage.create({
      content: `<b>Special Damage Effect:</b> ${effect}`,
      speaker: ChatMessage.getSpeaker()
    });
  });
}

/**
 * Build the content for a chat message.
 *
 * @async
 * @param {object} data - The data that will be passed to the Handlebars
 * template.
 * @returns {string} The raw HTML of the chat message to be posted.
 */
export async function buildChatMessageContent(data) {
  const template = `systems/mythic-2-0/templates/chat/${data.template}.hbs`;
  return await renderTemplate(template, data);
}

/**
 * Builds the i tag holding the scatter direction arrow.
 *
 * @param {number} roll - The roll result for the scatter direction.
 * @returns {string} The HTML i tag with the rotated scatter arrow.
 */
export function getScatterArrow(roll) {
  const compass = {
    10: 315,
     9: 270,
     8: 225,
     7: 180,
     6: 180,
     5: 135,
     4: 90,
     3: 45,
     2: 0,
     1: 0
  }
  const rotation = `transform: rotate(${compass[roll]}deg)`;
  return `<i class="fas fa-arrow-circle-up" style="${rotation}"></i>`;
}

/*
 * Provides the localization path for postable item chat flavor.
 *
 * @param {object} item - The Item that is being rolled to chat.
 * @returns {string} The localization path.
 */
export function getPostableItemFlavorPath(item) {
  switch(item.type) {
    case "ability":
      return `mythic.characterTalents.abilities.type.${item.system.type}`;
    case "armor":
      return "mythic.chat.armor.flavor";
    case "education":
      return "mythic.chat.education.flavor";
    case "equipment":
      return "mythic.chat.equipment.flavor";
    case "weapon":
      return "mythic.chat.weapon.flavor";
    default:
      return "";
  }
}

/*
 * Post a message to chat.
 *
 * @async
 * @param {object} data - The data that will be passed to the Handlebars
 * template.
 * @param {object} actor - The Actor that is rolling the message to chat.
 */
export async function postChatMessage(data, actor) {
  const mode = game.settings.get("core", "rollMode");
  const audioOptions = {
    src: "sounds/dice.wav",
    volume: 0.8,
    autoplay: true,
    loop: false
  };

  const chatOptions = {
    user: game.user.id,
    speaker: ChatMessage.getSpeaker({ actor: actor }),
    flavor: data.flavor,
    content: await buildChatMessageContent(data)
  };

  await AudioHelper.play(audioOptions, true);
  await ChatMessage.create(ChatMessage.applyRollMode(chatOptions, mode), {});
}

async function getScatterOptions(degrees = 0) {
  const template = "systems/mythic-2-0/templates/chat/scatter-dialog.hbs";
  const html = await renderTemplate(template, {dof: degrees});
  return new Promise(resolve => {
    const data = {
      title: localize("mythic.chat.scatter.title"),
      content: html,
      buttons: {
        roll: {
          label: localize("mythic.chat.actions.roll"),
          callback: html => resolve(_processTestOptions(html[0].querySelector("form")))
        },
        cancel: {
          label: localize("mythic.chat.actions.cancel"),
          callback: html => resolve({cancelled: true})
        }
      },
      default: "roll",
      close: () => resolve({cancelled: true})
    };
    new Dialog(data, null).render(true);
  });
}

async function getSpecialOptions(rule) {
  const template = "systems/mythic-2-0/templates/chat/special-rule-dialog.hbs";
  const html = await renderTemplate(template, {rule: rule});
  const name = localize("mythic.weaponSheet.specialRules." + rule);
  return new Promise(resolve => {
    const data = {
      title: `${localize("mythic.chat.special.title")}: ${name}`,
      content: html,
      buttons: {
        roll: {
          label: localize("mythic.chat.actions.roll"),
          callback: html => resolve(_processSpecialOptions(html[0].querySelector("form")))
        },
        cancel: {
          label: localize("mythic.chat.actions.cancel"),
          callback: html => resolve({cancelled: true})
        }
      },
      default: "roll",
      close: () => resolve({cancelled: true})
    };
    new Dialog(data, null).render(true);
  });
}

async function onScatter(event) {
  await AudioHelper.play({
    src: "sounds/dice.wav",
    volume: 0.8,
    autoplay: true,
    loop: false
  }, true);

  const element = event.currentTarget;
  element.classList.remove("scatter");
  element.innerHTML = element.dataset.scatter;
}

async function onSpecial(event) {
  const element = event.currentTarget;
  const options = element.dataset.rule !== "needle"
    ? await getSpecialOptions(element.dataset.rule) : { cancelled: false };

  if (options.cancelled) return;
  if (element.dataset.rule !== "needle" && isNaN(options.hits)) {
    makeUIError("mythic.chat.error.nan");
  } else {
    const formula = element.dataset.formula.toLowerCase().split("d");
    let newFormula = "";
    if (element.dataset.rule === "needle") {
      newFormula = `${formula[0]}D10`;
    } else if (["cryo", "flame"].includes(element.dataset.rule)) {
      newFormula += `${options.hits * parseInt(formula[0])}D`;
      newFormula += formula.length === 2 ? formula[1] : "1";
    }
    const roll = await new Roll(newFormula).roll({ async: true });

    const data = {
      hits: options.hits || 1,
      render: await roll.render(),
      rule: element.dataset.rule,
      template: "special-rule-chat"
    };
    await postChatMessage(data, game.actors.get(element.dataset.actor_id));
  }
}

function _processSpecialOptions(form) {
  return { hits: parseInt(form.hits.value) };
}

function _processTestOptions(form) {
  return {
    dof: parseInt(form.dof.value),
    distance: parseInt(form.distance.value),
    isZeroG: form.isZeroG.checked
  };
}


function getSpecialDamageEffect(location, damage) {
  // Replace this with your actual data structure and logic!
    const specialDamageTables = {
    "Neck": [
      {min:1, max:25, effects:["Whiplash (1)"]},
      {min:26, max:40, effects:["Whiplash (2)"]},
      {min:41, max:55, effects:["Whiplash (3)", "Bloodloss (1)"]},
      {min:56, max:70, effects:["Whiplash (4)", "Bloodloss (2)", "Looming Death (20)"]},
      {min:71, max:Infinity, effects:["Whiplash (4)", "Bloodloss (4)", "Looming Death (1d10)"]}
    ],
    "Mouth": [
      {min:1, max:20, effects:["Lockjaw (1)"]},
      {min:21, max:30, effects:["Lockjaw (5)"]},
      {min:31, max:40, effects:["Lockjaw (10)", "Lose 1d5 Teeth"]},
      {min:41, max:50, effects:["Lockjaw (20)", "Whiplash (2)", "Lose 2d5 Teeth"]},
      {min:51, max:Infinity, effects:["Lockjaw (Permanent)", "Whiplash (4)", "Lose 2d10 Teeth"]}
    ],
    "Nose": [
      {min:1, max:20, effects:["Lost (2)", "Nose Broken"]},
      {min:21, max:30, effects:["Lost (4)", "Nose Broken"]},
      {min:31, max:40, effects:["Gasping (2)", "Nose Broken"]},
      {min:41, max:50, effects:["Gasping (3)", "Nose Broken"]},
      {min:51, max:Infinity, effects:["Gasping (4)", "Nose Lost"]}
    ],
    "Eyes": [
      {min:1, max:20, effects:["Vision Loss (3)"]},
      {min:21, max:30, effects:["Vision Loss (5)"]},
      {min:31, max:40, effects:["Vision Loss (10)", "Flinch (1)"]},
      {min:41, max:50, effects:["Vision Loss (10)", "Flinch (2)", "Whiplash (1)"]},
      {min:51, max:Infinity, effects:["Vision Loss (60)", "Concussed (3d5)", "Eye Lost"]}
    ],
    "Ear": [
      {min:1, max:20, effects:["Tinnitus (1)"]},
      {min:21, max:30, effects:["Tinnitus (3)"]},
      {min:31, max:40, effects:["Tinnitus (5)", "Flinch (1)"]},
      {min:41, max:50, effects:["Tinnitus (10)", "Flinch (2)", "Whiplash (1)"]},
      {min:51, max:Infinity, effects:["Tinnitus (60)", "Concussed (3d5)", "Ear Lost"]}
    ],
    "Forehead": [
      {min:1, max:30, effects:["Lost (2)"]},
      {min:31, max:50, effects:["Lost (4)", "Shellshock (1)"]},
      {min:51, max:65, effects:["Lost (6)", "Shellshock (2)"]},
      {min:66, max:80, effects:["Lost (10)", "Shellshock (3d5)", "Looming Death (10)"]},
      {min:81, max:Infinity, effects:["Instant Death", "Head destroyed"]}
    ],
    "Left Hand": [
      {min:1, max:25, effects:["Flinch (1)"]},
      {min:26, max:40, effects:["Flinch (1)", "Drop"]},
      {min:41, max:55, effects:["Flinch (3)", "Drop (3)", "Bone Broken (Fracture)"]},
      {min:56, max:70, effects:["Flinch (3)", "Drop (5)", "Bone Broken (Shatter)"]},
      {min:71, max:Infinity, effects:["Flinch (5)", "Hand Lost"]}
    ],
    "Right Hand": [],  // will be filled as Left Hand
    "Left Forearm": [
      {min:1, max:30, effects:["Flinch (1)"]},
      {min:31, max:50, effects:["Flinch (2)", "Paralyzed (1)"]},
      {min:51, max:65, effects:["Flinch (5)", "Bone Broken (Fracture)"]},
      {min:66, max:80, effects:["Flinch (6)", "Bone Broken (Shatter)"]},
      {min:81, max:Infinity, effects:["Looming Death (10)", "Arm Lost"]}
    ],
    "Right Forearm": [], // same as Left Forearm
    "Left Bicep": [],    // same as Left Forearm
    "Right Bicep": [],   // same as Left Forearm
    "Left Elbow": [
      {min:1, max:25, effects:["Weakened (1)"]},
      {min:26, max:40, effects:["Weakened (2)", "Drop"]},
      {min:41, max:55, effects:["Weakened (4)", "Drop (2)", "Bone Broken (Fracture)"]},
      {min:56, max:70, effects:["Weakened (4)", "Paralyzed (2)", "Bone Broken (Shatter)"]},
      {min:71, max:Infinity, effects:["Looming Death (9)", "Arm Lost"]}
    ],
    "Left Shoulder": [], // same as Left Elbow
    "Right Elbow": [],   // same as Left Elbow
    "Right Shoulder": [],// same as Left Elbow
    "Left Foot": [
      {min:1, max:25, effects:["Slowed (2)"]},
      {min:26, max:40, effects:["Slowed (3)", "Knockdown"]},
      {min:41, max:55, effects:["Slowed (5)", "Knockdown (2)", "Bone Broken (Fracture)"]},
      {min:56, max:70, effects:["Slowed (6)", "Knockdown Prone (2)", "Bone Broken (Shatter)"]},
      {min:71, max:Infinity, effects:["Slowed (10)", "Knockdown Prone (4)", "Foot Lost"]}
    ],
    "Right Foot": [],           // same as Left Foot
    "Left Shin & Thigh": [
      {min:1, max:30, effects:["Slowed (1)"]},
      {min:31, max:50, effects:["Slowed (3)"]},
      {min:51, max:65, effects:["Slowed (6)", "Paralyzed (2)", "Bone Broken (Fracture)"]},
      {min:66, max:80, effects:["Slowed (7)", "Paralyzed (3)", "Bone Broken (Shatter)"]},
      {min:81, max:Infinity, effects:["Slowed (10)", "Paralyzed (4)", "Looming Death (8)", "Leg Lost"]}
    ],
    "Right Shin & Thigh": [],   // same as Left Shin & Thigh
    "Left Knee & Hip": [
      {min:1, max:25, effects:["Knockdown"]},
      {min:26, max:40, effects:["Knockdown (1)"]},
      {min:41, max:55, effects:["Knockdown (2)", "Slowed (3)", "Bone Broken (Fracture)"]},
      {min:56, max:70, effects:["Knockdown (3)", "Slowed (5)", "Bone Broken (Shatter)"]},
      {min:71, max:Infinity, effects:["Knockdown (10)", "Slowed (10)", "Looming Death (8)", "Leg Lost"]}
    ],
    "Right Knee & Hip": [],     // same as Left Knee & Hip
    "Pelvis": [
      {min:1, max:25, effects:["Slowed (2)"]},
      {min:26, max:40, effects:["Slowed (3)", "Tattered (2)"]},
      {min:41, max:55, effects:["Slowed (4)", "Tattered (3)", "Bone Broken (Fracture)"]},
      {min:56, max:70, effects:["Slowed (4)", "Tattered (5)", "Bone Broken (Shatter)"]},
      {min:71, max:Infinity, effects:["Slowed (Permanent)", "Tattered (20)", "Bone Broken (Shatter)"]}
    ],
    "Intestines": [
      {min:1, max:25, effects:["Tattered (2)"]},
      {min:26, max:40, effects:["Tattered (3)", "Weakened (2)"]},
      {min:41, max:50, effects:["Tattered (4)", "Weakened (4)"]},
      {min:51, max:60, effects:["Tattered (5)", "Weakened (5)", "Looming Death (15)"]},
      {min:61, max:Infinity, effects:["Tattered (6)", "Weakened (5)", "Looming Death (1d10)"]}
    ],
    "Spine": [
      {min:1,   max:25, effects:["Flinch (1)", "Drop", "Knockdown"]},
      {min:26,  max:40, effects:["Flinch (2)", "Drop (2)", "Knockdown (1)"]},
      {min:41,  max:55, effects:["Paralyzed (2)", "Knockdown (3)", "Bone Broken (Fracture)"]},
      {min:56,  max:70, effects:["Paralyzed (5)", "Knockdown Prone (5)", "Bone Broken (Shatter)"]},
      {min:71,  max:Infinity, effects:["Spine destroyed", "Instant Death"]}
    ],
    "Stomach/Kidney/Liver": [
      {min:1,   max:25, effects:["Gasping (1)"]},
      {min:26,  max:40, effects:["Gasping (2)", "Tattered (1)"]},
      {min:41,  max:50, effects:["Gasping (3)", "Tattered (2)"]},
      {min:51,  max:60, effects:["Gasping (4)", "Tattered (5)", "Looming Death (20)"]},
      {min:61,  max:Infinity, effects:["Gasping (5)", "Tattered (6)", "Looming Death (10)"]}
    ],
    "Heart": [
      {min:1,   max:25, effects:["Winded (5)"]},
      {min:26,  max:40, effects:["Winded (10)", "Concussed (2d5)", "Looming Death (5d10)"]},
      {min:41,  max:50, effects:["Winded (10)", "Concussed (3d5)", "Looming Death (3d10)"]},
      {min:51,  max:60, effects:["Winded (Permanent)", "Concussed (3d5)", "Looming Death (1d10)"]},
      {min:61,  max:Infinity, effects:["Heart destroyed", "Instant Death"]}
    ],
    "Lungs": [
      {min:1,   max:25, effects:["Winded (2)", "Gasping (2)"]},
      {min:26,  max:40, effects:["Winded (3)", "Gasping (3)"]},
      {min:41,  max:50, effects:["Winded (4)", "Gasping (5)", "Looming Death (20)"]},
      {min:51,  max:60, effects:["Winded (5)", "Gasping (5)", "Looming Death (15)"]},
      {min:61,  max:Infinity, effects:["Winded (6)", "Gasping (5)", "Choking"]}
    ],
    "Ribcage (no organ struck)": [
      {min:1,   max:25, effects:["Winded (1)", "Gasping (1)"]},
      {min:26,  max:40, effects:["Winded (2)", "Gasping (1)"]},
      {min:41,  max:55, effects:["Winded (3)", "Gasping (2)"]},
      {min:56,  max:70, effects:["Winded (4)", "Gasping (4)", "Bone Broken (Fracture)"]},
      {min:71,  max:Infinity, effects:["Winded (5)", "Gasping (4)", "Bone Broken (Shatter)"]}
    ]
  };

  // Fill in the “same as” entries by copying
  specialDamageTables["Right Hand"]           = specialDamageTables["Left Hand"];
  specialDamageTables["Right Forearm"]        = specialDamageTables["Left Forearm"];
  specialDamageTables["Left Bicep"]           = specialDamageTables["Left Forearm"];
  specialDamageTables["Right Bicep"]          = specialDamageTables["Left Forearm"];
  specialDamageTables["Left Shoulder"]        = specialDamageTables["Left Elbow"];
  specialDamageTables["Right Elbow"]          = specialDamageTables["Left Elbow"];
  specialDamageTables["Right Shoulder"]       = specialDamageTables["Left Elbow"];
  specialDamageTables["Right Foot"]           = specialDamageTables["Left Foot"];
  specialDamageTables["Right Shin & Thigh"]   = specialDamageTables["Left Shin & Thigh"];
  specialDamageTables["Right Knee & Hip"]     = specialDamageTables["Left Knee & Hip"];
  const dmgNum = Number(damage);
  return specialDamageTables[location]?.[dmgNum] || "No special effect.";
}