/*
 * Pet Life core: "Is it safe?" and "Call the vet now" lists, built in and offline.
 *
 * These are well-known dangers, not a complete list. Something missing from here is not proof it's safe, and the app
 * always says so. When a pet has eaten something, the advice is the same: call the vet or an animal poison control
 * line now, with the packaging in hand.
 */
(function (root) {
  "use strict";
  var PL = (root.PetLife = root.PetLife || {});

  var MAMMALS = ["dog", "cat", "rabbit", "small", "ferret", "horse"];
  var MOST = MAMMALS.concat(["bird", "reptile"]);

  // { name, also: [other words people type], kinds: [who it harms], why }
  var DANGERS = [
    { name: "Chocolate and cocoa", also: ["chocolate", "cocoa", "brownie", "cocoa mulch"], kinds: MOST, why: "Has theobromine and caffeine. Dark and baking chocolate are the worst." },
    { name: "Grapes, raisins and currants", also: ["grape", "raisin", "currant", "sultana"], kinds: ["dog", "cat", "ferret"], why: "Can cause sudden kidney failure in dogs, even in small amounts." },
    { name: "Xylitol (birch sugar)", also: ["xylitol", "birch sugar", "sugar free gum", "sugar-free gum", "gum", "sugar free candy", "some peanut butter"], kinds: ["dog", "ferret"], why: "A sweetener in sugar-free gum, sweets, some peanut butters and toothpaste. Drops a dog's blood sugar fast and can harm the liver." },
    { name: "Onions, garlic, leeks and chives", also: ["onion", "garlic", "leek", "chive", "shallot", "onion powder", "garlic powder"], kinds: MOST, why: "Damage red blood cells, raw, cooked or as powder." },
    { name: "Alcohol", also: ["beer", "wine", "liquor", "alcohol"], kinds: MOST, why: "Even a little is dangerous for a small body." },
    { name: "Coffee, tea and energy drinks", also: ["coffee", "caffeine", "tea", "energy drink", "soda", "cola"], kinds: MOST, why: "Caffeine can cause a racing heart, shaking and seizures." },
    { name: "Macadamia nuts", also: ["macadamia"], kinds: ["dog"], why: "Can cause weakness, shaking and fever in dogs." },
    { name: "Raw bread dough", also: ["dough", "yeast", "raw dough"], kinds: ["dog", "cat", "ferret"], why: "Rises in the stomach and makes alcohol as it ferments." },
    { name: "Avocado", also: ["avocado", "guacamole"], kinds: ["bird", "rabbit", "small", "horse", "reptile"], why: "Persin in avocado can be deadly to birds and harms rabbits, rodents, horses and reptiles." },
    { name: "Lilies", also: ["lily", "lilies", "daylily", "easter lily", "tiger lily"], kinds: ["cat"], why: "Any part, even pollen or the vase water, can cause kidney failure in cats." },
    { name: "Human pain medicine", also: ["ibuprofen", "advil", "motrin", "naproxen", "aleve", "acetaminophen", "paracetamol", "tylenol", "aspirin", "pain killer", "painkiller"], kinds: MOST, why: "Ibuprofen, naproxen and acetaminophen (paracetamol) can poison pets. Never give any human medicine unless your vet says so." },
    { name: "Dog flea treatment on a cat", also: ["permethrin", "dog flea", "flea drops", "spot on", "spot-on"], kinds: ["cat"], why: "Many dog flea and tick treatments have permethrin, which is very toxic to cats. Use only products made for cats." },
    { name: "Tea tree oil and strong essential oils", also: ["tea tree", "essential oil", "diffuser", "eucalyptus oil", "peppermint oil"], kinds: ["cat", "dog", "bird"], why: "Can be absorbed through the skin or breathed in. Cats and birds are most at risk." },
    { name: "Antifreeze", also: ["antifreeze", "coolant", "ethylene glycol"], kinds: MOST, why: "Tastes sweet and a lick can be deadly. Get help even if your pet seems fine." },
    { name: "Rat and mouse poison", also: ["rat poison", "mouse poison", "rodenticide", "bait"], kinds: MOST, why: "Can cause bleeding inside the body days later." },
    { name: "Cooked bones", also: ["bone", "chicken bone", "cooked bone", "rib bone"], kinds: ["dog", "cat"], why: "Splinter and can cut or block the gut." },
    { name: "Sago palm", also: ["sago", "sago palm", "cycad"], kinds: ["dog", "cat"], why: "Every part, especially the seeds, can cause liver failure." },
    { name: "Yew", also: ["yew"], kinds: MOST, why: "The leaves and seeds are poisonous to nearly every animal." },
    { name: "Salty snacks", also: ["salt", "chips", "crisps", "pretzel", "salted"], kinds: ["bird", "dog", "cat", "small"], why: "Too much salt is dangerous, and small birds need very little to get sick." },
    { name: "Overheated nonstick pans", also: ["teflon", "nonstick", "non-stick", "ptfe", "pan fumes"], kinds: ["bird"], why: "Fumes from overheated nonstick coating can kill birds in minutes. Keep birds far from the kitchen." },
    { name: "Fireflies", also: ["firefly", "fireflies", "lightning bug"], kinds: ["reptile"], why: "Deadly to bearded dragons and other lizards." },
  ];

  function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim(); }

  /** Finds the dangers matching what was typed. kindId narrows it to one kind of pet ("" for all). */
  function check(text, kindId) {
    var q = norm(text);
    if (q.length < 3) return [];
    return DANGERS.filter(function (x) {
      var words = [x.name].concat(x.also).map(norm);
      return words.some(function (w) { return w.indexOf(q) >= 0 || (q.length >= 4 && q.indexOf(w) >= 0 && w.length >= 3); });
    }).map(function (x) {
      return { name: x.name, why: x.why, kinds: x.kinds, forThisPet: !kindId || x.kinds.indexOf(kindId) >= 0 };
    });
  }

  // Signs that mean "call a vet or an emergency vet now".
  var EMERGENCY = [
    "Trouble breathing, choking, or blue or very pale gums",
    "Collapse, can't stand, or a seizure",
    "Bleeding that won't stop, or a deep wound",
    "Ate something poisonous, or might have",
    "Hit by a car or a bad fall, even if they seem fine",
    "Very hot, panting hard and weak after heat",
    "Vomiting or diarrhea again and again, or with blood",
    "Crying out in pain, or a swollen, hard belly",
  ];
  var EMERGENCY_BY_KIND = {
    dog: ["Swollen, tight belly with retching that brings nothing up (bloat)"],
    cat: ["Straining in the litter box with little or no pee, especially a male cat"],
    rabbit: ["No droppings or not eating for about 12 hours"],
    small: ["Not eating, or no droppings, for about 12 hours"],
    bird: ["Fluffed up, sitting on the cage floor, or tail bobbing with each breath"],
    horse: ["Rolling, pawing, looking at the belly or not passing manure (colic)"],
    reptile: ["Not moving or responding, or a swollen, bleeding mouth"],
    fish: ["Gasping at the surface, or many fish sick at once (test the water now)"],
    ferret: ["Straining to poop or not eating, which can mean a blockage"],
  };

  function emergencySigns(kindId) { return (EMERGENCY_BY_KIND[kindId] || []).concat(EMERGENCY); }

  PL.safety = { DANGERS: DANGERS, check: check, emergencySigns: emergencySigns, EMERGENCY: EMERGENCY, EMERGENCY_BY_KIND: EMERGENCY_BY_KIND };
})(typeof window !== "undefined" ? window : globalThis);
