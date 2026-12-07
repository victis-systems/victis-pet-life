/*
 * Pet Life core: "Pet questions", a small offline library of everyday pet-care answers.
 *
 * Every answer is written in Pet Life's own words from the page in its sources, which was opened and read on the date
 * in `checked`. Nothing here is medical: no diagnosis, no medicine, no doses. Questions that sound like a health
 * problem get the "call your vet" card instead (isHealthQuestion), with the emergency signs from safety.js.
 *
 * Nothing in this file goes online. Source links open in the phone's own browser only when the person taps one.
 *
 * To add an entry: write the answer in your own words (2 to 4 short sentences), open the source page yourself and
 * check it says the same thing, copy its exact address, and keep it to everyday care. See CLAUDE.md and docs/SOURCES.md.
 */
(function (root) {
  "use strict";
  var PL = (root.PetLife = root.PetLife || {});

  var CHECKED = "2026-12-07";
  var ALL = ["dog", "cat", "bird", "rabbit", "small", "fish", "reptile", "ferret", "horse", "other"];

  var TOPICS = [
    { id: "food", label: "Food and water", icon: "🥣" },
    { id: "training", label: "Training", icon: "🎓" },
    { id: "behavior", label: "Behavior", icon: "💭" },
    { id: "grooming", label: "Grooming and teeth", icon: "🪮" },
    { id: "home", label: "Home, space and toys", icon: "🏠" },
    { id: "newpet", label: "A new pet", icon: "🌱" },
    { id: "safety", label: "Safety and weather", icon: "🛡️" },
    { id: "travel", label: "Travel and time away", icon: "🧳" },
  ];

  // The pages the answers come from. Every address was opened and read on CHECKED.
  function src(title, site, url) { return { title: title, site: site, url: url }; }
  var S = {
    aspcaDog: src("General Dog Care", "ASPCA", "https://www.aspca.org/pet-care/dog-care/general-dog-care"),
    akcPotty: src("How to Potty Train a Puppy", "American Kennel Club", "https://www.akc.org/expert-advice/training/how-to-potty-train-a-puppy/"),
    hwCrate: src("Crate training 101", "Humane World for Animals", "https://www.humaneworld.org/resources/crate-training-101"),
    aspcaMouthing: src("Mouthing, Nipping and Biting in Puppies", "ASPCA", "https://www.aspca.org/pet-care/dog-care/common-dog-behavior-issues/mouthing-nipping-and-biting-puppies"),
    aspcaChewing: src("Destructive Chewing", "ASPCA", "https://aspca.org/pet-care/dog-care/common-dog-behavior-issues/destructive-chewing"),
    hwBarking: src("How to get your dog to stop barking", "Humane World for Animals", "https://www.humaneworld.org/resources/how-get-your-dog-stop-barking"),
    vcaJumping: src("Greeting Behavior: Jumping Up", "VCA Animal Hospitals", "https://vcahospitals.com/know-your-pet/dog-behavior-problems-greeting-behavior-jumping-up"),
    akcLeash: src("How to Teach a Puppy to Walk on a Leash", "American Kennel Club", "https://www.akc.org/expert-advice/training/teach-puppy-walk-leash/"),
    akcRecall: src("How to Teach Your Dog to Come When Called", "American Kennel Club", "https://www.akc.org/expert-advice/training/teach-your-dog-to-come-when-called/"),
    aspcaSeparation: src("Separation Anxiety", "ASPCA", "https://www.aspca.org/pet-care/dog-care/common-dog-behavior-issues/separation-anxiety"),
    rspcaFireworks: src("Fireworks and pets", "RSPCA", "https://www.rspca.org.uk/adviceandwelfare/fireworks/pets"),
    akcSocial: src("Puppy Socialization", "American Kennel Club", "https://www.akc.org/expert-advice/training/puppy-socialization/"),
    pdsaExercise: src("How much exercise does your dog need?", "PDSA", "https://www.pdsa.org.uk/pet-help-and-advice/looking-after-your-pet/puppies-dogs/how-much-exercise-does-your-dog-need"),
    csuTeeth: src("How to brush your dog's teeth", "Colorado State University Veterinary Health", "https://csuveterinaryhealth.org/how-to-brush-your-dogs-teeth/"),
    avmaDental: src("Pet dental care", "American Veterinary Medical Association", "https://avma.org/petdental"),
    akcNails: src("How to Trim Dog Nails", "American Kennel Club", "https://www.akc.org/expert-advice/dog-care/how-to-trim-dog-nails/"),
    aspcaDogCat: src("Introducing Dogs to Small Pets and Cats", "ASPCA", "https://www.aspca.org/pet-care/general-pet-care/introducing-dogs-small-pets-and-cats"),
    aspcaDogDog: src("Introducing Dogs to Each Other", "ASPCA", "https://www.aspca.org/pet-care/general-pet-care/introducing-dogs-each-other"),
    avmaWarm: src("Warm weather pet safety", "American Veterinary Medical Association", "https://avma.org/resources/pet-owners/petcare/warm-weather-pet-safety"),
    avmaCold: src("Cold weather pet safety", "American Veterinary Medical Association", "https://www.avma.org/sites/default/files/resources/ColdWeatherSafety.pdf"),
    hwToys: src("Safe dog toys", "Humane World for Animals", "https://www.humaneworld.org/resources/safe-dog-toys"),
    hwDigging: src("How to stop dogs from digging", "Humane World for Animals", "https://www.humaneworld.org/resources/stop-dogs-digging"),
    cornellCar: src("Traveling safely with your dog", "Cornell University College of Veterinary Medicine", "https://vet.cornell.edu/departments-centers-and-institutes/riney-canine-health-center/canine-health-information/traveling-safely-with-your-dog-cars-planes-and-pet-friendly-stays"),
    akcBath: src("Bath time: towels, brushes, dog shampoo and more", "American Kennel Club", "https://www.akc.org/expert-advice/health/its-bath-time-towels-brushes-dog-shampoo-and-more/"),
    rspcaAuGroom: src("Why and how should I groom my dog?", "RSPCA Australia", "https://kb.rspca.org.au/knowledge-base/why-and-how-should-i-groom-my-dog/"),
    hwPositive: src("Positive reinforcement training", "Humane World for Animals", "https://www.humaneworld.org/resources/positive-reinforcement-training"),
    aspcaGuarding: src("Food Guarding", "ASPCA", "https://www.aspca.org/pet-care/dog-care/common-dog-behavior-issues/food-guarding"),
    hwNewDog: src("Bringing your new dog home", "Humane World for Animals", "https://www.humaneworld.org/resources/bringing-your-new-dog-home"),

    aspcaLitter: src("Litter Box Problems", "ASPCA", "https://www.aspca.org/pet-care/cat-care/common-cat-behavior-issues/litter-box-problems"),
    cornellFeed: src("How often should you feed your cat?", "Cornell Feline Health Center", "https://www.vet.cornell.edu/departments-centers-and-institutes/cornell-feline-health-center/health-information/feline-health-topics/how-often-should-you-feed-your-cat"),
    pdsaScratch: src("How to stop my cat scratching", "PDSA", "https://pdsa.org.uk/pet-help-and-advice/looking-after-your-pet/kittens-cats/how-to-stop-my-cat-scratching"),
    aspcaClaws: src("Trimming Your Cat's Claws", "ASPCA", "https://www.aspca.org/pet-care/general-pet-care/trimming-your-cats-claws"),
    aspcaCatCat: src("Introducing Your Cat to a New Cat", "ASPCA", "https://www.aspca.org/pet-care/general-pet-care/introducing-your-cat-new-cat"),
    aspcaCatGroom: src("Cat Grooming Tips", "ASPCA", "https://aspca.org/pet-care/cat-care/cat-grooming-tips"),
    vcaIndoor: src("Enrichment for Indoor Cats", "VCA Animal Hospitals", "https://vcahospitals.com/know-your-pet/enrichment-for-indoor-cats"),
    aspcaCarrier: src("Teaching Your Cat to Ride in a Carrier", "ASPCA", "https://www.aspca.org/pet-care/general-pet-care/teaching-your-cat-ride-carrier"),
    pdsaMilk: src("Vet Q&A: Can cats drink milk?", "PDSA", "https://www.pdsa.org.uk/what-we-do/blog/vet-qa-can-cats-drink-milk"),
    aspcaPetting: src("Overstimulation and Petting-Induced Aggression", "ASPCA", "https://www.aspca.org/pet-care/general-pet-care/overstimulation-and-petting-induced-aggression"),
    cpKnead: src("Why do cats knead?", "Cats Protection", "https://www.cats.org.uk/cats-blog/why-do-cats-knead"),
    cpNight: src("Behaviour focus: night-time waking", "Cats Protection", "https://www.cats.org.uk/cats-blog/behaviour-focus-night-time-waking"),
    petmdCounter: src("How to get your cat to stay off the kitchen counter", "PetMD", "https://petmd.com/cat/behavior/how-get-your-cat-stay-kitchen-counter"),
    cornellToys: src("Safe toys and gifts", "Cornell Feline Health Center", "https://www.vet.cornell.edu/departments-centers-and-institutes/cornell-feline-health-center/health-information/feline-health-topics/safe-toys-and-gifts"),
    bluecrossPlay: src("How to play with your cat", "Blue Cross", "https://www.bluecross.org.uk/node/4522"),
    pdsaKitten: src("Socialising your kitten", "PDSA", "https://www.pdsa.org.uk/pet-help-and-advice/looking-after-your-pet/kittens-cats/socialising-your-kitten"),
    spcaNewCat: src("Bringing your new cat home", "SPCA New Zealand", "https://www.spca.nz/advice-and-welfare/article/bringing-your-new-cat-home?cat=pets"),

    rspcaRabbitDiet: src("Rabbit diet", "RSPCA", "https://www.rspca.org.uk/adviceandwelfare/pets/rabbits/diet"),
    hrsLitter: src("Litterboxes", "House Rabbit Society", "https://rabbit.org/care/litterboxes/"),
    rspcaRabbitCompany: src("Rabbit company", "RSPCA", "https://www.rspca.org.uk/adviceandwelfare/pets/rabbits/company"),
    rspcaRabbitHome: src("Rabbit environment", "RSPCA", "https://rspca.org.uk/adviceandwelfare/pets/rabbits/environment"),
    pdsaRabbitHold: src("How to hold a rabbit safely", "PDSA", "https://pdsa.org.uk/pet-help-and-advice/looking-after-your-pet/rabbits/how-to-hold-a-rabbit-safely"),
    hrsProof: src("Bunny-proofing", "House Rabbit Society", "https://rabbit.org/care/bunny-proofing/"),
    bluecrossRabbitGroom: src("Grooming your rabbit", "Blue Cross", "https://www.bluecross.org.uk/advice/rabbit/wellbeing-and-care/grooming-your-rabbit"),
    rspcaAuGuinea: src("How should I care for my guinea pig?", "RSPCA Australia", "https://www.rspca.org.au/latest-news/blog/how-should-i-care-my-guinea-pig/"),
    pdsaHamster: src("The ideal home for your hamster", "PDSA", "https://pdsa.org.uk/pet-help-and-advice/looking-after-your-pet/small-pets/the-ideal-home-for-your-hamster"),

    rspcaAuBirds: src("How to help your pet bird have a good life", "RSPCA Australia", "https://rspca.org.au/blog/2022/how-help-your-pet-bird-have-good-life"),
    vcaBudgie: src("Budgies: feeding", "VCA Animal Hospitals", "https://vcahospitals.com/know-your-pet/budgies-feeding"),
    vcaPtfe: src("Teflon (PTFE) poisoning in birds", "VCA Animal Hospitals", "https://vcahospitals.com/know-your-pet/teflon-polytetrafluoroethylene-poisoning-in-birds"),
    aspcaBird: src("Safe and fun enrichment activities for birds", "ASPCA", "https://www.aspca.org/news/safe-and-fun-enrichment-activities-birds"),

    rspcaAuCycle: src("Why is the nitrogen cycle important when setting up an aquarium?", "RSPCA Australia", "https://kb.rspca.org.au/Why-is-an-understanding-of-the-nitrogen-cycle-important-when-setting-up-a-fish-aquarium_454.html"),
    rspcaTank: src("Fish environment", "RSPCA", "https://www.rspca.org.uk/adviceandwelfare/pets/fish/environment"),
    rspcaAuGoldfish: src("How should I care for my goldfish?", "RSPCA Australia", "https://kb.rspca.org.au/knowledge-base/how-should-i-care-for-my-goldfish/"),
    spcaGoldfish: src("Debunking goldfish myths", "SPCA New Zealand", "https://spca.nz/advice-and-welfare/article/debunking-goldfish-myths"),

    vcaBeardie: src("Bearded dragons: housing", "VCA Animal Hospitals", "https://vcahospitals.com/know-your-pet/bearded-dragons-housing"),
    vcaGecko: src("Leopard geckos: care", "VCA Animal Hospitals", "https://vcahospitals.com/know-your-pet/leopard-geckos-care"),
    cdcReptiles: src("Reptiles and amphibians", "CDC", "https://cdc.gov/healthy-pets/about/reptiles-and-amphibians.html"),
    vcaTurtle: src("Aquatic turtles: housing", "VCA Animal Hospitals", "https://vcahospitals.com/know-your-pet/turtles-aquatic---housing"),
    avmaReptile: src("Selecting a pet reptile", "American Veterinary Medical Association", "https://avma.org/resources/pet-owners/petcare/selecting-pet-reptile"),

    bfChoose: src("Choosing a pet", "Best Friends Animal Society", "https://bestfriends.org/resources/general-pet-care/choosing-pet"),
    cdcKit: src("Pet preparedness kit", "CDC", "https://www.cdc.gov/healthy-pets/emergency-preparedness/preparedness-kit.html"),
    aahaChip: src("Pet microchipping FAQs", "American Animal Hospital Association", "https://www.aaha.org/resources/pet-microchipping-faqs/"),
    pdsaHoliday: src("Pet boarding, kennels and holiday care", "PDSA", "https://pdsa.org.uk/pet-help-and-advice/looking-after-your-pet/all-pets/pet-boarding-kennels-and-holiday-care"),
    aspcaPlants: src("Toxic and Non-Toxic Plants", "ASPCA", "https://www.aspca.org/pet-care/animal-poison-control/toxic-and-non-toxic-plants"),
  };

  function q(id, kinds, topic, question, answer, sources) {
    return { id: id, question: question, answer: answer, kinds: kinds, topic: topic, sources: sources, checked: CHECKED };
  }

  var ENTRIES = [
    // ---- Dogs: food -------------------------------------------------------------------------------------------
    q("dog-puppy-meals", ["dog"], "food", "How many meals a day does a puppy need?",
      "Young puppies eat little and often. A common plan is four meals a day from 8 to 12 weeks, three meals from 3 to 6 months, and two meals from 6 months to a year. The food's label and your vet can help with how much.", [S.aspcaDog]),
    q("dog-adult-meals", ["dog"], "food", "How often should I feed my adult dog?",
      "Once a day is enough for many adult dogs, though bigger dogs may do better with two meals. The food's label and your vet can help with how much.", [S.aspcaDog]),
    q("dog-people-food", ["dog"], "food", "Can I give my dog food from my plate?",
      "Keep people food to a minimum. Treats and extras together should be less than a tenth of what your dog eats, so the main food stays balanced. Some foods are dangerous, so check \"Is it safe?\" first.", [S.aspcaDog]),
    q("dog-water", ["dog"], "food", "Should my dog have water out all the time?",
      "Yes. Keep fresh, clean water where your dog can always reach it.", [S.aspcaDog]),

    // ---- Dogs: grooming ---------------------------------------------------------------------------------------
    q("dog-bath-often", ["dog"], "grooming", "How often should I bathe my dog?",
      "Most dogs only need a bath a few times a year, or when they get really dirty or smelly. Regular brushing does more day to day and keeps the coat clean between baths.", [S.aspcaDog, S.akcBath]),
    q("dog-bath-how", ["dog"], "grooming", "How do I give my dog a bath?",
      "Brush out tangles first. Use warm water and a shampoo made for dogs, not people. Rinse very well so no soap is left in the coat, then towel your dog dry.", [S.akcBath]),
    q("dog-brushing", ["dog"], "grooming", "How often should I brush my dog's coat?",
      "It depends on the coat: dogs with thick double coats do best with daily brushing, and short coats need less. Use a brush that suits the coat, keep sessions short and give rewards. Brushing is also a good time to check for ticks and grass seeds.", [S.rspcaAuGroom]),
    q("dog-groomer", ["dog"], "grooming", "Do I need a professional groomer?",
      "You can do brushing and most upkeep at home. Dogs whose coats need clipping are best taken to a professional groomer.", [S.rspcaAuGroom]),
    q("dog-teeth", ["dog"], "grooming", "How do I brush my dog's teeth?",
      "Aim for every day, with a toothpaste made for pets and a soft brush or finger brush. Start slowly and build up over a week or two. Keep it short and give lots of praise.", [S.csuTeeth]),
    q("dog-dental-chews", ["dog", "cat"], "grooming", "Do dental chews clean teeth?",
      "Brushing is the best way to remove plaque at home, but it can't remove hardened tartar. If you buy chews or treats for teeth, look for the VOHC seal, and have your pet's teeth checked at their yearly vet visit.", [S.avmaDental]),
    q("dog-nails", ["dog"], "grooming", "How often should I trim my dog's nails?",
      "Every 3 to 4 weeks suits most dogs. Get your dog used to having paws handled, trim just the tip, and stay clear of the quick, the pink part inside the nail. A grinder is another option, and a vet or groomer can show you how.", [S.akcNails]),

    // ---- Dogs: training ---------------------------------------------------------------------------------------
    q("dog-potty-when", ["dog"], "training", "When should I take my puppy out to potty?",
      "Take your puppy out first thing in the morning, last thing at night, and after naps, meals and play. Reward the moment they finish.", [S.akcPotty]),
    q("dog-potty-hold", ["dog"], "training", "How long can a puppy hold it?",
      "A rough guide is about one hour for each month of age, so a 3-month-old puppy can wait about three hours. Plan potty breaks around that.", [S.akcPotty]),
    q("dog-potty-accident", ["dog"], "training", "What do I do when my puppy has an accident inside?",
      "Don't scold. Clean the spot with an enzyme cleaner so the smell doesn't draw them back, and go out more often. Reward right away every time they go outside.", [S.akcPotty]),
    q("dog-crate-start", ["dog"], "training", "How do I get my dog used to a crate?",
      "Make the crate a nice place: toss treats inside, leave the door open and feed meals in it. Once your dog goes in happily, close the door for short times and slowly build up to about half an hour while you're home.", [S.hwCrate]),
    q("dog-crate-size", ["dog"], "training", "What size crate should I get?",
      "Big enough for your dog to stand up and turn around, and not much bigger. A crate that's just big enough also helps with potty training.", [S.hwCrate, S.akcPotty]),
    q("dog-crate-long", ["dog"], "training", "How long can my dog stay in a crate?",
      "Puppies under 6 months shouldn't be crated for more than 3 to 4 hours at a time. Never use the crate as a punishment, so it stays a safe place.", [S.hwCrate]),
    q("dog-crate-whine", ["dog"], "training", "My dog whines in the crate. What should I do?",
      "Try to ignore it at first, so whining doesn't become the way out. If it goes on, your dog may need to go out: take them out to potty.", [S.hwCrate]),
    q("dog-puppy-biting", ["dog"], "training", "How do I stop my puppy biting my hands?",
      "When teeth touch skin, give a high yelp and let your hand go limp, then stop playing for 10 to 20 seconds. Offer a chew toy instead. Don't hit, and don't pull your hand away fast, which can make it a game.", [S.aspcaMouthing]),
    q("dog-chewing", ["dog"], "behavior", "How do I stop my dog chewing my things?",
      "Put tempting things away and give plenty of chew toys, swapping them so they stay interesting. When you catch your dog chewing something wrong, swap it for a toy and praise them. More exercise helps, and a taste deterrent spray can protect furniture.", [S.aspcaChewing]),
    q("dog-teething", ["dog"], "behavior", "When does puppy teething stop?",
      "Puppies chew a lot while their adult teeth come in, which is usually over by about 6 months. Chewing after that is often boredom, so add exercise and toys.", [S.aspcaChewing]),
    q("dog-chew-punish", ["dog"], "behavior", "Should I punish my dog for something they chewed earlier?",
      "No. Punishing after the fact doesn't teach your dog anything. Prevent it next time by putting things away and redirecting in the moment.", [S.aspcaChewing]),
    q("dog-barking", ["dog"], "behavior", "How can I get my dog to bark less?",
      "Work out what sets the barking off and take that away where you can. Teach something else to do instead, such as going to their bed, and make sure they get enough exercise. Don't yell.", [S.hwBarking]),
    q("dog-attention-bark", ["dog"], "behavior", "My dog barks at me for attention. What do I do?",
      "Ignore the barking completely: no looking, talking or touching. The moment your dog is quiet, reward them.", [S.hwBarking]),
    q("dog-jumping", ["dog"], "training", "How do I stop my dog jumping on people?",
      "Take away all attention when your dog jumps: turn away and say nothing. Reward and greet them only when all four paws are on the floor, and teach a sit for greetings. Everyone in the house needs to do the same.", [S.vcaJumping]),
    q("dog-leash", ["dog"], "training", "How do I stop my dog pulling on the leash?",
      "Reward your dog often for walking near you and looking back at you. When the leash goes tight, stop, say their name and reward them for coming back to you. Give sniff breaks too.", [S.akcLeash]),
    q("dog-recall", ["dog"], "training", "How do I teach my dog to come when called?",
      "Start indoors, close up, and reward with something your dog really loves. Slowly add distance, and use a long line outside until it's reliable. Reward every single time.", [S.akcRecall]),
    q("dog-recall-angry", ["dog"], "training", "Should I tell my dog off when they finally come back?",
      "No. Always sound happy and reward them when they come, even if it took a while. If coming to you ends in trouble, they'll be slower next time.", [S.akcRecall]),
    q("dog-treats-train", ["dog"], "training", "How do I use treats to train my dog?",
      "Reward within a second or two of the behavior you want, so your dog links the two. Use short, clear cue words, and say \"good\" as you give the treat.", [S.hwPositive]),
    q("dog-same-words", ["dog"], "training", "Why should everyone use the same words for my dog?",
      "If one person says \"down\" for lying down and another uses it for getting off the sofa, your dog can't learn either. Agree on cue words as a family and all use them.", [S.hwPositive]),
    q("dog-fade-treats", ["dog"], "training", "Will I always need treats to train my dog?",
      "No. Give praise along with every treat, and once a behavior is learned, slowly give treats less often. Praise and attention keep it going.", [S.hwPositive]),
    q("dog-separation", ["dog"], "behavior", "My dog gets upset when I leave. What can help?",
      "Keep leaving and coming home calm and low-key. Give a food-stuffed toy only when you go, and practise short absences that slowly get longer. Don't punish, since it adds to the worry, and ask your vet or a qualified behavior expert if it's more than mild.", [S.aspcaSeparation]),
    q("dog-fireworks", ["dog"], "safety", "How do I help my dog through fireworks?",
      "Walk your dog in daylight before fireworks start. Set up a cozy hiding spot, close curtains and put on background noise like the TV. Stay calm and never punish fear, and make sure their microchip details are up to date in case they bolt.", [S.rspcaFireworks]),
    q("dog-socialize", ["dog"], "training", "How do I socialize my puppy?",
      "The first three months are when puppies learn fastest what's normal. Gently show them new people, sounds, floors and short car rides, going slowly and using treats. Puppy classes are a good step once their vaccinations have started.", [S.akcSocial]),
    q("dog-exercise", ["dog"], "home", "How much exercise does my dog need?",
      "Most dogs need at least one or two walks a day, and some active breeds need one to two hours. Brain games and sniffing count too. In hot weather, walk in the cooler parts of the day.", [S.pdsaExercise]),
    q("dog-puppy-exercise", ["dog"], "home", "How much exercise should a puppy get?",
      "Puppies should build up exercise slowly with short walks and play, not long runs. Your vet can suggest what suits your puppy's breed and size.", [S.pdsaExercise]),
    q("dog-senior-walks", ["dog"], "home", "Does my older dog still need walks?",
      "Yes, though usually less. Shorter, gentler walks plus sniffing and brain games keep older dogs fit and happy.", [S.pdsaExercise]),
    q("dog-meet-cat", ["dog", "cat"], "newpet", "How do I introduce my dog and my cat?",
      "Keep them apart at first and swap bedding so they learn each other's smell. Then let them see each other with the dog on a leash, rewarding calm, and close the distance over days or weeks. Don't leave them alone together until you're sure.", [S.aspcaDogCat]),
    q("dog-small-pets", ["dog", "rabbit", "small", "bird"], "safety", "Can my dog live with a rabbit, bird or hamster?",
      "Many dogs see small pets as prey. Introduce them slowly with the dog on a leash, and never leave a dog loose with a small pet without watching, even a calm dog.", [S.aspcaDogCat]),
    q("dog-meet-dog", ["dog"], "newpet", "How do I introduce two dogs?",
      "Meet on neutral ground, both on loose leashes, and walk side by side first. Pick up toys and chews they might guard. Watch them closely at first and feed them apart.", [S.aspcaDogDog]),
    q("dog-hot-car", ["dog", "cat"], "safety", "Can I leave my dog in the car for a few minutes?",
      "No. A car heats up fast, even with the windows cracked. Take your pet with you or leave them at home.", [S.avmaWarm, S.cornellCar]),
    q("dog-hot-pavement", ["dog"], "safety", "Is hot pavement bad for my dog's paws?",
      "It can be. Hot asphalt can burn paws, so walk in the cooler parts of the day and keep off hot pavement.", [S.avmaWarm]),
    q("pet-hot-weather", ["dog", "cat", "rabbit", "small", "ferret", "other"], "safety", "How do I keep my pet safe in hot weather?",
      "Make sure there's always water and shade, and keep exercise to the cooler hours. Flat-faced pets and overweight pets are more at risk, so be extra careful with them.", [S.avmaWarm]),
    q("pet-cold-weather", ["dog", "cat"], "safety", "How do I keep my pet safe in cold weather?",
      "Bring pets inside when it's very cold and keep walks short. A coat helps short-coated dogs. Any pet that's outside needs a dry, sheltered spot and water that isn't frozen.", [S.avmaCold]),
    q("dog-salt", ["dog"], "safety", "Is road salt bad for my dog's paws?",
      "Salt and de-icers can irritate paws and aren't good to lick. Wipe your dog's paws after winter walks.", [S.avmaCold]),
    q("cat-car-hood", ["cat"], "safety", "Why bang on the car hood in winter?",
      "Cats sometimes curl up near a warm engine. A few knocks on the hood before you start the car gives them a chance to get out.", [S.avmaCold]),
    q("dog-toys", ["dog"], "home", "What toys are safe for my dog?",
      "Pick toys too big to swallow and take off strings or ribbons. Watch your dog with squeaky toys, and throw out toys once they start falling apart.", [S.hwToys]),
    q("dog-toys-bored", ["dog"], "home", "My dog gets bored of toys. What can I do?",
      "Rotate them: put some away and swap a few back in each week so they feel new. Mix active toys, puzzle toys that keep them busy, and a soft comfort toy.", [S.hwToys]),
    q("dog-digging", ["dog"], "behavior", "How do I stop my dog digging up the yard?",
      "Dogs dig for fun, to cool off, to hunt or to get out. More exercise and play helps, and so does a spot where digging is allowed, like a sandbox. Give shade and shelter, and don't punish digging after the fact.", [S.hwDigging]),
    q("dog-car", ["dog"], "travel", "How should my dog ride in the car?",
      "Use a crash-tested harness or a secured crate. Stop for breaks and water on long drives, and start with short practice trips if your dog isn't used to the car.", [S.cornellCar]),
    q("dog-car-window", ["dog"], "travel", "Can my dog put their head out the car window?",
      "It's safer not to. Keep your dog inside the car, secured with a harness or crate.", [S.cornellCar]),
    q("dog-food-guarding", ["dog"], "behavior", "My dog growls when I go near their food bowl. What do I do?",
      "Don't punish the growl or take the food away, which makes it worse. Instead, toss a tasty treat toward the bowl from a distance and slowly move closer over many meals. Feed them apart from other pets, keep children away, and get a professional's help if there's any risk of a bite.", [S.aspcaGuarding]),
    q("dog-new-home", ["dog"], "newpet", "What do I need before bringing a new dog home?",
      "Have a collar with an ID tag, a leash, food and water bowls, a bed and some toys ready. Agree on house rules as a family before the dog arrives, like where they sleep and whether they're allowed on the sofa.", [S.hwNewDog]),
    q("dog-settle-in", ["dog"], "newpet", "How long does a new dog take to settle in?",
      "Keep the first week quiet, with the same daily routine. Treat a new dog as not yet house-trained, even an adult. Settling in fully can take weeks or months.", [S.hwNewDog]),
    q("dog-lift", ["dog"], "home", "How do I pick up my dog safely?",
      "Put one hand under the chest and support the back end with your other arm. Never lift a dog by the front legs, tail or the back of the neck.", [S.aspcaDog]),
    q("pet-id-tag", ["dog", "cat"], "safety", "Does my pet need an ID tag if they're microchipped?",
      "Yes, use both. A tag lets anyone call you straight away, while the chip is a backup that can't fall off.", [S.aspcaDog, S.aahaChip]),

    // ---- Cats -------------------------------------------------------------------------------------------------
    q("cat-litter-count", ["cat"], "home", "How many litter boxes do I need?",
      "One per cat, plus one extra. So two cats need three boxes, ideally in different places.", [S.aspcaLitter]),
    q("cat-litter-clean", ["cat"], "home", "How often should I clean the litter box?",
      "Scoop at least once a day. Once a week, empty it, wash it and fill it with fresh litter.", [S.aspcaLitter]),
    q("cat-litter-type", ["cat"], "home", "What litter do cats like best?",
      "Most cats like unscented, clumping litter. Keep it about one to two inches deep.", [S.aspcaLitter]),
    q("cat-litter-place", ["cat"], "home", "Where should I put the litter box?",
      "In a quiet spot away from food and water, where your cat can see around and get away easily. Many cats dislike covered boxes and liners.", [S.aspcaLitter]),
    q("cat-litter-stopped", ["cat"], "behavior", "My cat stopped using the litter box. What should I do?",
      "A sudden change can have a health cause, so have your vet check your cat first. Then look at the box: is it clean, in a quiet place, with litter they like? Clean any accidents with an enzyme cleaner, not ammonia.", [S.aspcaLitter]),
    q("cat-feed-often", ["cat"], "food", "How often should I feed my cat?",
      "Most adult cats do well with one or two meals a day. Leaving food out all day can lead to weight gain, so measured meals are usually better.", [S.cornellFeed]),
    q("cat-kitten-meals", ["cat"], "food", "How many meals does a kitten need?",
      "Kittens do best with about three meals a day until 6 months old, then two meals a day until they're a year old.", [S.cornellFeed]),
    q("cat-wet-dry", ["cat"], "food", "Is wet or dry food better for my cat?",
      "Either can be fine, as long as the food says it's complete and balanced. Make sure there's always plenty of fresh water.", [S.cornellFeed]),
    q("cat-milk", ["cat"], "food", "Can I give my cat milk?",
      "It's best not to. Most adult cats can't digest milk well, and they don't need it once they're weaned. Water is all they need to drink.", [S.pdsaMilk]),
    q("cat-water", ["cat"], "food", "How can I make water easy for my cat?",
      "Put several water bowls around the home, or try a pet water fountain. Keep the water fresh.", [S.pdsaMilk]),
    q("cat-scratch-sofa", ["cat"], "behavior", "How do I stop my cat scratching the sofa?",
      "Scratching is normal, so give your cat somewhere better to do it rather than trying to stop it. Put a sturdy scratching post right in front of the spot they use, and cover the sofa for a while. Play near the post to draw them to it.", [S.pdsaScratch]),
    q("cat-scratch-post", ["cat"], "home", "What kind of scratching post should I get?",
      "Tall and sturdy enough that it doesn't wobble when your cat stretches up. Having several posts around the home helps.", [S.pdsaScratch]),
    q("cat-claws", ["cat"], "grooming", "How do I trim my cat's claws?",
      "Get your cat used to having paws touched first. Gently press a toe pad to push the claw out, and clip just the sharp tip, well away from the pink quick. Do one or two claws at a time with a special treat, and stop if your cat gets upset.", [S.aspcaClaws]),
    q("cat-claws-often", ["cat"], "grooming", "How often do my cat's claws need trimming?",
      "About every 10 days to two weeks.", [S.aspcaCatGroom]),
    q("cat-brush", ["cat"], "grooming", "How often should I brush my cat?",
      "Short-haired cats do well with brushing once or twice a week. Long-haired cats need it every few days, and combing helps stop mats from forming.", [S.aspcaCatGroom]),
    q("cat-bath", ["cat"], "grooming", "Should I bathe my cat?",
      "Usually not; cats keep themselves clean. Only bathe a cat that's very dirty or got into something, using a shampoo made for cats.", [S.aspcaCatGroom]),
    q("cat-meet-cat", ["cat"], "newpet", "How do I introduce a new cat to my cat?",
      "Keep the new cat in their own room at first and swap bedding so they learn each other's smell. Feed them on either side of the door, then let them see each other through a gate. Move on to short, watched visits, and spread extra litter boxes, bowls and beds around the home.", [S.aspcaCatCat]),
    q("cat-indoor-happy", ["cat"], "home", "How do I keep an indoor cat happy?",
      "Give them climbing and watching spots like cat trees and window perches, scratching posts, and puzzle feeders. Play with a wand toy at least three short times a day. Some cats enjoy a harness walk or a safe outdoor enclosure.", [S.vcaIndoor]),
    q("cat-indoor-safe", ["cat"], "safety", "Is it okay to keep my cat indoors?",
      "Yes. Indoor cats are safe from traffic and fights. They just need things to do: play, climbing spots and places to look outside.", [S.vcaIndoor]),
    q("cat-play-how", ["cat"], "home", "What's the best way to play with my cat?",
      "Move a wand toy like prey, darting and hiding, and let your cat catch it at the end. Several short sessions work better than one long one. Put string toys away afterward.", [S.bluecrossPlay]),
    q("cat-play-hands", ["cat"], "training", "Is it okay to play with my kitten using my hands?",
      "It's best not to. Don't let your kitten play with your hands or feet; use wand toys instead.", [S.bluecrossPlay]),
    q("cat-carrier", ["cat"], "travel", "How do I get my cat to like the carrier?",
      "Leave the carrier out at home with soft bedding in it. Feed meals near it, then inside it, and slowly start closing the door for short times. Practise carrying it around the house before a real trip.", [S.aspcaCarrier]),
    q("cat-car-trip", ["cat"], "travel", "How do I take my cat in the car?",
      "Use a sturdy carrier and cover it to help your cat feel safe. Never open the carrier while you're travelling.", [S.aspcaCarrier]),
    q("cat-petting-bite", ["cat"], "behavior", "Why does my cat bite me when I pet them?",
      "Some cats get overstimulated by petting. Watch for a twitching tail, ears turning back, a head turn or big pupils, and stop at the first sign. Keep petting short, let your cat come to you, and never punish. If it's new behavior, check with your vet.", [S.aspcaPetting]),
    q("cat-knead", ["cat"], "behavior", "Why does my cat knead?",
      "Kittens knead while nursing, and many cats keep doing it as adults. It's thought to be a comforting habit, often seen when they feel relaxed.", [S.cpKnead]),
    q("cat-night", ["cat"], "behavior", "My cat wakes me up at night. What can I do?",
      "Cats are naturally busiest at dawn and dusk. Play with them during the day and in the evening, and try splitting food into smaller meals or using a timed feeder. Don't scold, and if it's new behavior, it's worth a vet check.", [S.cpNight]),
    q("cat-counter", ["cat"], "training", "How do I keep my cat off the counters?",
      "Cats like high places, food and attention, so give them a better high spot like a cat tree and praise them there. Put food away, and make the counter less fun for a while with foil or sticky tape. Skip the spray bottle.", [S.petmdCounter]),
    q("cat-spray-bottle", ["cat"], "training", "Should I use a spray bottle on my cat?",
      "No. Punishment doesn't teach your cat what to do instead. Give them a better option and reward it.", [S.petmdCounter, S.aspcaPetting]),
    q("cat-toys-safe", ["cat"], "home", "Which cat toys are safe?",
      "Avoid string, yarn, ribbon and toys with small parts or loose feathers that can be swallowed. Paper bags, boxes and ping pong balls make cheap, safe toys. Swap toys around to keep them interesting.", [S.cornellToys]),
    q("cat-string", ["cat"], "safety", "Is string safe for my cat to play with?",
      "Only while you're playing together. String, ribbon and wand toys can be swallowed, so put them away when you're done.", [S.cornellToys, S.bluecrossPlay]),
    q("cat-kitten-social", ["cat"], "training", "How do I socialize a kitten?",
      "The first couple of months matter most. Gently get your kitten used to people, household sounds, being handled and the carrier, with treats. A few new things a day is plenty, and slow down if they seem scared.", [S.pdsaKitten]),
    q("cat-new-home", ["cat"], "newpet", "How do I help a new cat settle in?",
      "Start with one quiet room with food, water, a litter box, a bed and a hiding spot, for the first few days. Let your cat come out to you in their own time. Introduce other pets slowly.", [S.spcaNewCat]),
    q("cat-outside-when", ["cat"], "newpet", "When can my new cat go outside?",
      "Keep an adult cat indoors for about three to four weeks first, so they learn this is home.", [S.spcaNewCat]),
    q("cat-fireworks", ["cat"], "safety", "How do I help my cat through fireworks?",
      "Keep your cat indoors and close windows and curtains. Give them places to hide and let them stay hidden; don't try to coax them out.", [S.rspcaFireworks]),

    // ---- Rabbits ----------------------------------------------------------------------------------------------
    q("rabbit-diet", ["rabbit"], "food", "What should my rabbit eat?",
      "Mostly hay, as much as they want, every day; it should be most of what they eat. Add fresh leafy greens and a small, measured amount of rabbit pellets. Change their diet slowly, and keep fresh water out.", [S.rspcaRabbitDiet]),
    q("rabbit-carrots", ["rabbit"], "food", "Can my rabbit eat lots of carrots?",
      "No. Carrots are only an occasional treat. Hay and leafy greens are what rabbits need.", [S.rspcaRabbitDiet]),
    q("rabbit-muesli", ["rabbit"], "food", "Is rabbit muesli okay?",
      "It's best avoided. Hay and leafy greens with a small amount of plain rabbit pellets is a better diet.", [S.rspcaRabbitDiet]),
    q("rabbit-litter", ["rabbit"], "training", "Can I litter train my rabbit?",
      "Yes. Put hay in or right next to the box, since rabbits like to eat and go at the same time. Start in a small area, and give more space as they get it right. Spayed or neutered rabbits learn more easily.", [S.hrsLitter]),
    q("rabbit-litter-type", ["rabbit"], "home", "What litter is safe for my rabbit?",
      "Avoid pine or cedar shavings, clumping cat litter and dusty clay litter. Putting hay in or over the box makes it more inviting.", [S.hrsLitter]),
    q("rabbit-friend", ["rabbit"], "home", "Does my rabbit need a friend?",
      "Yes. Rabbits are social and need another rabbit for company; people can't fully take that place. A neutered male and female pair often works well, and bonding should be done slowly.", [S.rspcaRabbitCompany]),
    q("rabbit-guinea", ["rabbit", "small"], "home", "Can a rabbit live with a guinea pig?",
      "It's not a good idea. They have different needs, and a rabbit can hurt a guinea pig. Each is happiest with its own kind.", [S.rspcaRabbitCompany, S.rspcaAuGuinea]),
    q("rabbit-space", ["rabbit"], "home", "How much space does my rabbit need?",
      "Much more than a hutch. A pair of rabbits needs an area of at least about 3 by 2 meters and 1 meter high, with access to it all the time. Add places to hide and keep them somewhere not too hot or cold.", [S.rspcaRabbitHome]),
    q("rabbit-hold", ["rabbit"], "home", "How do I pick up my rabbit?",
      "Put one hand under the chest and the other under the back legs, and hold them close to your body and low down. Never lift by the ears or the scruff. Many rabbits dislike being held, so children should sit on the floor to cuddle.", [S.pdsaRabbitHold]),
    q("rabbit-proof", ["rabbit"], "safety", "How do I rabbit-proof my home?",
      "Rabbits chew, so cover cables with tubing or move them out of reach. Protect baseboards, move houseplants up high, and give plenty of chew toys.", [S.hrsProof]),
    q("rabbit-groom", ["rabbit"], "grooming", "How often should I groom my rabbit?",
      "Short-haired rabbits need brushing about once a week, and long-haired rabbits every day, with more during moulting. Don't cut out mats yourself; ask your vet or a groomer. Nails need trims too, avoiding the quick.", [S.bluecrossRabbitGroom]),

    // ---- Small pets -------------------------------------------------------------------------------------------
    q("guinea-care", ["small"], "home", "What do guinea pigs need?",
      "At least one other guinea pig, a big enclosure with places to hide, unlimited hay and fresh greens every day. Handle them gently and close to the ground.", [S.rspcaAuGuinea]),
    q("guinea-vitamin-c", ["small"], "food", "Why do guinea pigs need vitamin C from food?",
      "Guinea pigs need vitamin C from what they eat. Fresh leafy greens every day, along with unlimited hay, help them get it. Ask your vet if you're unsure about their diet.", [S.rspcaAuGuinea]),
    q("hamster-cage", ["small"], "home", "How big should a hamster cage be?",
      "At least 100 by 50 centimeters of floor, with bedding deep enough to burrow, about 25 centimeters. Bigger is better.", [S.pdsaHamster]),
    q("hamster-alone", ["small"], "home", "Can hamsters live together?",
      "Syrian hamsters must live alone, and dwarf hamsters are usually best kept alone as pets too.", [S.pdsaHamster]),
    q("hamster-wheel", ["small"], "home", "What wheel does my hamster need?",
      "A solid wheel with no gaps or rungs, big enough that their back stays straight: at least 30 centimeters across for a Syrian and 20 for a dwarf.", [S.pdsaHamster]),
    q("hamster-handle", ["small"], "home", "When should I handle my hamster?",
      "Hamsters sleep in the day and wake in the evening, so handle them when they're up. Sit on the floor so a fall is short.", [S.pdsaHamster]),
    q("small-fireworks", ["rabbit", "small", "bird"], "safety", "How do I protect small pets from fireworks?",
      "Bring outdoor hutches indoors or into a shed or garage, and partly cover cages and enclosures to muffle the noise and flashes.", [S.rspcaFireworks]),

    // ---- Birds ------------------------------------------------------------------------------------------------
    q("bird-friend", ["bird"], "home", "Does my bird need a friend?",
      "Many pet birds are very social and do best with a bird of the same kind. They also need daily time with you.", [S.rspcaAuBirds, S.aspcaBird]),
    q("bird-out-of-cage", ["bird"], "home", "Does my bird need time out of the cage?",
      "Yes. Birds need chances to fly and explore. Make the room safe first by removing hazards.", [S.rspcaAuBirds, S.aspcaBird]),
    q("budgie-seed", ["bird"], "food", "Is a seed-only diet okay for my budgie?",
      "No. Seed alone is missing things birds need. A pellet food made for budgies should be the base, with some fresh vegetables. Avocado and salty foods are off-limits.", [S.vcaBudgie]),
    q("budgie-switch", ["bird"], "food", "How do I switch my bird to pellets?",
      "Slowly, over several weeks. Mix pellets in with the old food, little by little, and make sure your bird is eating them.", [S.vcaBudgie]),
    q("budgie-grit", ["bird"], "food", "Does my budgie need grit?",
      "No. Budgies don't need grit.", [S.vcaBudgie]),
    q("bird-nonstick", ["bird"], "safety", "Are nonstick pans dangerous for my bird?",
      "Yes. Fumes from overheated nonstick coating can kill birds quickly. Keep birds out of the kitchen, open windows when you cook, and consider cookware without a nonstick coating.", [S.vcaPtfe]),
    q("bird-bored", ["bird"], "home", "How do I keep my bird from getting bored?",
      "Let them forage for their food with puzzle toys. Swap toys often, and spend time every day talking with them and doing short training.", [S.aspcaBird]),
    q("bird-toys-safe", ["bird"], "safety", "Which bird toys should I avoid?",
      "Skip toys with string or yarn. Keep treats to a small part, under a tenth, of what your bird eats.", [S.aspcaBird]),

    // ---- Fish -------------------------------------------------------------------------------------------------
    q("fish-cycle", ["fish"], "home", "What does cycling a fish tank mean?",
      "It's growing the good bacteria that break down fish waste, before you add fish. It takes about 2 to 6 weeks. Use a test kit to know when the water is ready.", [S.rspcaAuCycle]),
    q("fish-new-tank", ["fish"], "newpet", "How soon can I add fish to a new tank?",
      "Not until the tank has cycled, which takes at least two weeks and often longer. Then add just a few fish at a time.", [S.rspcaTank, S.rspcaAuCycle]),
    q("fish-water-change", ["fish"], "home", "How often should I change the tank water?",
      "Change a small part of the water, around a tenth, each week. Don't empty and scrub the whole tank, which can undo the good bacteria.", [S.rspcaAuCycle]),
    q("fish-add", ["fish"], "newpet", "How do I add new fish to my tank?",
      "Turn the tank light off and float the closed bag in the tank for about 30 minutes, so the water temperature evens out. Then let the fish swim out gently. Don't add too many fish at once.", [S.rspcaTank]),
    q("fish-first-tank", ["fish"], "newpet", "How big should my first fish tank be?",
      "At least about 40 liters, kept out of direct sunlight. A filter is a must, and bigger tanks are easier to keep stable.", [S.rspcaTank]),
    q("fish-tap-water", ["fish"], "home", "Can I use tap water in my fish tank?",
      "Yes, but treat it first with a water conditioner that removes chlorine, which harms fish.", [S.rspcaTank, S.rspcaAuGoldfish]),
    q("goldfish-bowl", ["fish"], "home", "Can a goldfish live in a bowl?",
      "No. Goldfish grow big and need a filtered tank of at least about 50 liters.", [S.rspcaAuGoldfish, S.spcaGoldfish]),
    q("goldfish-feed", ["fish"], "food", "How much should I feed my goldfish?",
      "Once a day, only as much as they eat in about two minutes.", [S.rspcaAuGoldfish]),
    q("goldfish-memory", ["fish"], "behavior", "Do goldfish really have a three-second memory?",
      "No, that's a myth. Goldfish can remember things for months.", [S.spcaGoldfish]),
    q("goldfish-life", ["fish"], "newpet", "How long do goldfish live?",
      "With good care, often 10 to 15 years, and some live for decades. They keep growing too, so plan for a big tank.", [S.rspcaAuGoldfish, S.spcaGoldfish]),
    q("goldfish-alone", ["fish"], "home", "Should my goldfish live alone?",
      "Keep at least two goldfish, in a tank big enough for both.", [S.rspcaAuGoldfish]),

    // ---- Reptiles ---------------------------------------------------------------------------------------------
    q("beardie-heat", ["reptile"], "home", "How do I set up heat for a bearded dragon?",
      "Make one end warm and the other cool, so your dragon can move between them. Keep the heat source out of reach and check both ends with thermometers. Avoid heat rocks.", [S.vcaBeardie]),
    q("reptile-uvb", ["reptile"], "home", "How often should I replace a UVB bulb?",
      "About every 6 months, even if it still lights up.", [S.vcaBeardie, S.vcaTurtle]),
    q("beardie-sand", ["reptile"], "home", "Is sand okay for my bearded dragon?",
      "It's best avoided, along with other loose bedding. Give your dragon hides to rest in too.", [S.vcaBeardie]),
    q("gecko-tank", ["reptile"], "home", "What does a leopard gecko need?",
      "A tank with a screen top, a warm hide and a cool hide, and fresh water. Avoid sand and corncob bedding. They can live 10 to 15 years.", [S.vcaGecko]),
    q("gecko-food", ["reptile"], "food", "What do leopard geckos eat?",
      "Live insects. Feed the insects well before offering them (gut-loading), and lightly dust them as your vet suggests.", [S.vcaGecko]),
    q("reptile-germs", ["reptile"], "safety", "Can I catch germs from my reptile?",
      "Reptiles can carry Salmonella even when they look healthy. Wash your hands after touching them or their tank, keep them out of the kitchen, and don't kiss them.", [S.cdcReptiles]),
    q("reptile-kids", ["reptile"], "safety", "Are reptiles good pets for young children?",
      "Children under 5 shouldn't handle reptiles, because of the germ risk. Older children should wash their hands every time.", [S.cdcReptiles]),
    q("turtle-tank", ["reptile"], "home", "What does an aquatic turtle need?",
      "A large tank with a filter, a dry spot to climb out and bask under a heat lamp, and a UVB light. Change the water at least weekly.", [S.vcaTurtle]),
    q("reptile-choose", ["reptile"], "newpet", "What should I know before getting a reptile?",
      "Research the species first: how big it gets, how long it lives, what heat and light it needs, and whether it eats live food. Check it's legal where you live, choose captive-bred, and find a vet who sees reptiles.", [S.avmaReptile]),

    // ---- Any pet ----------------------------------------------------------------------------------------------
    q("choose-pet", ALL, "newpet", "How do I choose the right pet?",
      "Think about your time, energy, space, budget and how many years the pet may live. Shelter staff can help match you with an animal that fits your home.", [S.bfChoose]),
    q("puppy-or-adult", ["dog", "cat"], "newpet", "Should I get a young animal or an adult?",
      "Puppies and kittens take a lot of time, like frequent potty trips. An adult animal can be an easier fit for many homes, and shelters can tell you about its personality.", [S.bfChoose]),
    q("emergency-kit", ALL, "safety", "What goes in a pet emergency kit?",
      "About two weeks of food and water, bowls, a leash or carrier, copies of records and a list of medicines, a recent photo, and your vet's details. For cats, add litter and a box.", [S.cdcKit]),
    q("microchip-gps", ALL, "safety", "Does a microchip track my pet like GPS?",
      "No. A microchip only holds an ID number. When a vet or shelter scans it, they look the number up to find you.", [S.aahaChip]),
    q("microchip-register", ALL, "safety", "What do I do after my pet is microchipped?",
      "Register the chip with your details, and update them when you move or change phone number. A chip with old details can't bring your pet home.", [S.aahaChip]),
    q("holiday-care", ALL, "travel", "Who can look after my pet when I go away?",
      "A trusted friend, a pet sitter, or a kennel or cattery. Visit first, check they're licensed, book early and make sure vaccinations are up to date. Leave food, care instructions and your vet's details. Pet Life's pet sitter sheet can help.", [S.pdsaHoliday]),
    q("plants", ["dog", "cat", "horse"], "safety", "Which plants are safe for my pet?",
      "The ASPCA keeps a searchable list of plants that are toxic or safe for dogs, cats and horses. Check before bringing a new plant home, and use \"Is it safe?\" for common dangers like lilies.", [S.aspcaPlants]),
  ];

  // ---- Help resources for the "health question" card. Phone numbers are written as each service's own page shows them.
  var HELP_LINES = [
    { name: "ASPCA Animal Poison Control Center", phone: "(888) 426-4435", note: "Open 24 hours a day, every day. A consultation fee may apply.",
      url: "https://www.aspca.org/pet-care/animal-poison-control", site: "ASPCA" },
    { name: "Pet Poison Helpline", phone: "(855) 764-7661", note: "Open 24/7. A fee applies for each case.",
      url: "https://petpoisonhelpline.com/", site: "Pet Poison Helpline" },
  ];
  var LOW_COST = [
    { name: "Low-cost vet care and help paying vet bills", note: "Humane World for Animals lists low-cost clinics, vet schools and groups that help pay for care.",
      url: "https://www.humaneworld.org/resources/having-trouble-affording-your-pet", site: "Humane World for Animals" },
  ];

  // ---- Words that mean "this is about health, ask a vet" --------------------------------------------------------
  // A word ending in * matches any word starting with it; anything else must match whole words.
  var HEALTH = [
    "sick*", "ill", "illness", "unwell", "vomit*", "throw up", "throwing up", "threw up", "puke*", "diarrh*", "runny poo*",
    "blood*", "bleed*", "limp*", "lame", "lump*", "bump on", "swell*", "swollen", "seizure*", "fitting", "convuls*",
    "cough*", "sneez*", "wheez*", "runny nose", "discharge", "not eating", "won't eat", "wont eat", "stopped eating",
    "off food", "off their food", "not drinking", "drinking a lot", "peeing a lot", "letharg*", "weak", "weakness",
    "fever*", "pain*", "hurt*", "injur*", "wound*", "cut paw", "broken", "fracture*", "infect*", "rash*",
    "itch*", "hot spot", "hair loss", "losing hair", "bald patch*", "mange", "flea*", "tick", "ticks", "worm*", "deworm*",
    "parasite*", "allerg*", "tumor*", "tumour*", "cancer*", "cyst*", "diabet*", "kidney*", "liver", "heart", "arthrit*",
    "diagnos*", "symptom*", "disease*", "medicine*", "medication*", "meds", "pill*", "tablet*", "antibiotic*", "drug*",
    "dose*", "dosage*", "supplement*", "mg", "ml", "vaccin*", "jab", "jabs", "booster*", "spay*", "neuter*", "castrat*",
    "pregnan*", "giving birth", "in labor", "in labour", "poison*", "toxic", "ate", "eaten", "swallow*", "chok*",
    "breath*", "panting hard", "collaps*", "faint*", "unconscious", "shaking", "trembl*", "tremor*", "wobbl*",
    "paralys*", "paralyz*", "can't walk", "cant walk", "not moving", "dying", "dead", "emergency", "constipat*",
    "straining", "bloat*", "drool*", "bad breath", "scooting", "losing weight", "weight loss", "red eye*", "eye infection",
    "ear infection", "cloudy eye*", "gasping",
  ];

  function norm(s) { return String(s || "").toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim(); }
  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  var HEALTH_RE = new RegExp("(?:^| )(?:" + HEALTH.map(function (w) {
    return w.slice(-1) === "*" ? escRe(w.slice(0, -1)) + "[a-z']*" : escRe(w);
  }).join("|") + ")(?= |$)");

  // Everyday phrases that hold a health word but aren't a health question.
  var NOT_HEALTH = /(?:^| )(?:emergency kit|emergency kits|emergency preparedness)(?= |$)/g;

  /** True when the words sound like a symptom, illness, medicine or emergency, so the vet card shows first. */
  function isHealthQuestion(text) {
    var t = norm(text).replace(NOT_HEALTH, " ");
    return !!t.trim() && HEALTH_RE.test(t);
  }

  // ---- Search ---------------------------------------------------------------------------------------------------
  // Each group of words means the same thing for searching.
  var SYNONYMS = [
    ["dog", "dogs", "doggy", "canine", "pooch", "puppy", "pup", "puppies"], ["cat", "cats", "feline", "kitten", "kitty", "kittens"],
    ["potty", "toilet", "housetrain", "housetraining", "housebreak", "pee", "poop", "accident", "accidents", "wee"],
    ["litter", "tray", "box"], ["nail", "nails", "claw", "claws"], ["food", "feed", "feeding", "eat", "meal", "meals", "diet", "dinner"],
    ["bath", "bathe", "wash", "shampoo"], ["brush", "brushing", "groom", "grooming", "comb", "coat", "fur", "hair"],
    ["teeth", "tooth", "dental"], ["crate", "kennel"], ["leash", "lead", "pull", "pulling", "walk", "walks", "walking"],
    ["bite", "biting", "nip", "nipping", "mouthing"], ["chew", "chewing", "chews", "destroy", "destroys"], ["bark", "barking", "barks", "noisy"],
    ["jump", "jumping", "jumps"], ["scratch", "scratching", "scratches", "sofa", "couch", "furniture"], ["firework", "fireworks"],
    ["car", "drive", "travel", "trip", "ride", "journey"], ["hot", "heat", "summer", "warm", "sun"], ["cold", "winter", "snow", "ice", "freezing"],
    ["toy", "toys", "play", "playing", "bored", "boredom"], ["water", "drink", "drinking", "thirsty"], ["rabbit", "rabbits", "bunny", "bunnies"],
    ["hamster", "hamsters"], ["guinea", "cavy"], ["bird", "birds", "budgie", "budgies", "parrot", "parakeet", "cockatiel"],
    ["fish", "aquarium", "tank", "goldfish"], ["turtle", "turtles", "terrapin"], ["lizard", "reptile", "reptiles", "gecko", "dragon", "beardie"],
    ["holiday", "vacation", "away", "sitter", "boarding", "cattery"], ["chip", "microchip", "microchipped"], ["plant", "plants", "flower", "flowers"],
    ["come", "recall", "called"], ["new", "adopt", "adopting", "adopted", "bring", "bringing"], ["introduce", "introducing", "meet", "together"],
    ["anxious", "anxiety", "scared", "afraid", "fear", "nervous", "upset", "panic"], ["night", "nighttime", "morning", "wake", "wakes"],
    ["counter", "counters", "table", "kitchen"], ["treat", "treats", "reward", "rewards"], ["exercise", "active", "energy"],
  ];
  var SYN = {};
  SYNONYMS.forEach(function (g) { g.forEach(function (w) { SYN[w] = g; }); });
  var STOP = ["a", "an", "the", "my", "i", "is", "it", "to", "do", "does", "how", "what", "when", "why", "can", "should", "of", "for", "in",
    "on", "and", "or", "me", "with", "much", "many", "often", "get", "be", "are", "you", "your", "this", "that", "at", "from", "so", "about", "need", "needs",
    "stop", "less", "keep", "help", "make", "use", "want", "way", "best", "good", "okay", "ok", "them", "they", "their", "still", "really", "all", "any",
    "some", "have", "has", "will", "would", "could", "im", "out", "not", "too", "very", "please", "there", "if", "we", "our"];

  // Words that only name the kind of pet. A match on these alone isn't enough when other words were typed.
  var KIND_WORDS = {};
  ["dog", "cat", "rabbit", "hamster", "guinea", "pig", "bird", "fish", "turtle", "lizard", "pet"].forEach(function (w) {
    (SYN[w] || [w]).forEach(function (x) { KIND_WORDS[stem(x)] = true; });
  });

  function stem(w) {
    if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3);
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + "y";
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }
  function words(text) { return norm(text).replace(/'/g, "").split(" ").filter(function (w) { return w && STOP.indexOf(w) < 0 && STOP.indexOf(stem(w)) < 0; }); }
  function variants(w) {
    var out = {}, list = (SYN[w] || [w]).concat(SYN[stem(w)] || []);
    list.forEach(function (x) { out[stem(x)] = true; });
    out[stem(w)] = true;
    return Object.keys(out);
  }

  var INDEX = ENTRIES.map(function (en) {
    var qw = {}, aw = {};
    words(en.question).forEach(function (w) { qw[stem(w)] = true; });
    words(en.answer + " " + topicLabel(en.topic)).forEach(function (w) { aw[stem(w)] = true; });
    return { en: en, qw: qw, aw: aw };
  });

  function topicLabel(id) { for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].id === id) return TOPICS[i].label; return ""; }
  function forKind(en, kindId) { return !kindId || en.kinds.indexOf(kindId) >= 0; }

  /**
   * Finds entries for what was typed. kindId narrows to one kind of pet ("" for all), topicId to one topic.
   * Returns entries, best match first. With no words, returns every entry for that kind and topic in order.
   */
  function search(text, kindId, topicId) {
    var ws = words(text);
    var topical = ws.filter(function (w) { return !KIND_WORDS[stem(w)]; });
    var pool = INDEX.filter(function (x) { return forKind(x.en, kindId) && (!topicId || x.en.topic === topicId); });
    if (!ws.length) return pool.map(function (x) { return x.en; });
    var scored = pool.map(function (x, i) {
      var score = 0, hits = 0, topicalHit = !topical.length;
      ws.forEach(function (w) {
        var vs = variants(w), best = x.qw[stem(w)] ? 3.5 : 0;
        vs.forEach(function (v) {
          if (x.qw[v]) best = Math.max(best, 3);
          else if (x.aw[v]) best = Math.max(best, 1);
          else if (v.length >= 4) {
            for (var k in x.qw) if (k.indexOf(v) === 0) { best = Math.max(best, 2); break; }
          }
        });
        if (best) { hits++; if (!KIND_WORDS[stem(w)]) topicalHit = true; }
        score += best;
      });
      return { en: x.en, score: topicalHit ? score + (hits === ws.length ? 2 : 0) : 0, i: i };
    }).filter(function (x) { return x.score > 0; });
    scored.sort(function (a, b) { return b.score - a.score || a.i - b.i; });
    return scored.map(function (x) { return x.en; });
  }

  function byId(id) { for (var i = 0; i < ENTRIES.length; i++) if (ENTRIES[i].id === id) return ENTRIES[i]; return null; }

  PL.answers = {
    ENTRIES: ENTRIES, TOPICS: TOPICS, HELP_LINES: HELP_LINES, LOW_COST: LOW_COST, CHECKED: CHECKED,
    search: search, byId: byId, isHealthQuestion: isHealthQuestion, topicLabel: topicLabel,
  };
})(typeof window !== "undefined" ? window : globalThis);
