// The recorded voiceover (../voiceover/recording.m4a): which ranges each scene uses and what is said.
// All times are seconds in the recording. `line` marks where a scene's highlight line starts.
// Delete this file to go back to the synthetic `say` narration.
export const voice = {
 "hook-problem": {
  "segs": [
   [
    2.39,
    6.14
   ]
  ],
  "captions": [
   {
    "at": 2.64,
    "text": "Your announcement is written, but it's not public yet.",
    "line": 0
   }
  ]
 },
 "hook-api": {
  "segs": [
   [
    38.6,
    44.05
   ]
  ],
  "captions": [
   {
    "at": 38.8,
    "text": "And a lock only in your front end leaves the content readable through the API.",
    "line": 0
   }
  ]
 },
 "hook-plugin": {
  "segs": [
   [
    6.16,
    10.75
   ]
  ],
  "captions": [
   {
    "at": 6.3,
    "text": "This plugin for Payload CMS 3 puts a password on that page while the others stay open.",
    "line": 0
   }
  ]
 },
 "why-gap": {
  "segs": [
   [
    20.67,
    38.45
   ]
  ],
  "captions": [
   {
    "at": 20.92,
    "text": "Doesn't this exist already? Nope.",
    "line": 0
   },
   {
    "at": 23.75,
    "text": "Payload's access control is per user login, with no built-in shared password for one document."
   },
   {
    "at": 28.6,
    "text": "An older plugin was built for Payload 0.x, but not Payload 3.",
    "line": 1
   },
   {
    "at": 34.51,
    "text": "Site-wide gates, like basic auth, lock a whole site or static file.",
    "line": 2
   }
  ]
 },
 "why-adds": {
  "segs": [
   [
    44.5,
    56.75
   ]
  ],
  "captions": [
   {
    "at": 44.65,
    "text": "This plugin enforces the lock inside Payload itself, across its APIs, versions, and relationships.",
    "line": 0
   },
   {
    "at": 53.28,
    "text": "It also brings hashed passwords, share links, and more.",
    "line": 1
   }
  ]
 },
 "config": {
  "segs": [
   [
    63.28,
    80.1
   ]
  ],
  "captions": [
   {
    "at": 63.53,
    "text": "Setup starts in your Payload config. Choose which collections can be locked.",
    "line": 0
   },
   {
    "at": 68.48,
    "text": "List your trusted origins. They're required: with an empty list, unlocking is refused.",
    "line": 1
   },
   {
    "at": 73.94,
    "text": "Field encryption, public fields, and share links are optional.",
    "line": 2
   },
   {
    "at": 78.43,
    "text": "We'll walk through each one of these."
   }
  ]
 },
 "install": {
  "segs": [
   [
    85.72,
    95.81
   ]
  ],
  "captions": [
   {
    "at": 85.97,
    "text": "Install the plugin from npm, using npm or pnpm.",
    "line": 0
   },
   {
    "at": 90.49,
    "text": "Then regenerate the import map so the admin can load the password panel, and regenerate your types.",
    "line": 1
   }
  ]
 },
 "pages-list": {
  "segs": [
   [
    100.33,
    107.5
   ]
  ],
  "captions": [
   {
    "at": 100.58,
    "text": "In the admin, open a page you want to protect.",
    "line": 0
   },
   {
    "at": 105.04,
    "text": "Here it is, the Atlas 2.0 launch announcement."
   }
  ]
 },
 "panel": {
  "segs": [
   [
    110.4,
    114.72
   ]
  ],
  "captions": [
   {
    "at": 110.65,
    "text": "Below your own field is the Document password panel.",
    "line": 0
   },
   {
    "at": 113.0,
    "text": "The plugin adds this for you."
   }
  ]
 },
 "tick": {
  "segs": [
   [
    117.38,
    123.07
   ]
  ],
  "captions": [
   {
    "at": 117.63,
    "text": "Tick Password protect this document, and the two password fields appear.",
    "line": 0
   }
  ]
 },
 "mismatch": {
  "segs": [
   [
    125.77,
    130.08
   ]
  ],
  "captions": [
   {
    "at": 126.02,
    "text": "You have to type the password twice. If the two do not match, the panel will tell you.",
    "line": 0
   }
  ]
 },
 "apply": {
  "segs": [
   [
    134.47,
    139.6
   ]
  ],
  "captions": [
   {
    "at": 134.72,
    "text": "Enter it, confirm it,",
    "line": 0
   },
   {
    "at": 136.4,
    "text": "and then click Apply protection settings.",
    "line": 1
   }
  ]
 },
 "publish": {
  "segs": [
   [
    144.85,
    151.9
   ]
  ],
  "captions": [
   {
    "at": 145.1,
    "text": "Apply only fills in the form. Nothing changes till you save the document.",
    "line": 0
   },
   {
    "at": 149.87,
    "text": "Here, publish the changes."
   }
  ]
 },
 "saved": {
  "segs": [
   [
    164.5,
    169.55
   ]
  ],
  "captions": [
   {
    "at": 164.75,
    "text": "Saved. The password is stored as a salted scrypt hash, never in plain text.",
    "line": 0
   }
  ]
 },
 "list-badge": {
  "segs": [
   [
    175.31,
    183.7
   ]
  ],
  "captions": [
   {
    "at": 175.56,
    "text": "To see which pages are locked, open Columns and switch on Password Protection, Enabled.",
    "line": 0
   },
   {
    "at": 181.68,
    "text": "Locked pages get a protection badge.",
    "line": 1
   }
  ]
 },
 "change": {
  "segs": [
   [
    186.65,
    204.41
   ]
  ],
  "captions": [
   {
    "at": 186.9,
    "text": "To change the password, type a new one and save.",
    "line": 0
   },
   {
    "at": 192.56,
    "text": "To keep the current one, leave the fields blank and just save."
   },
   {
    "at": 196.9,
    "text": "A new password ends access for everyone who unlocked the old one.",
    "line": 1
   },
   {
    "at": 200.96,
    "text": "To remove protection, untick the box, apply, and save."
   }
  ]
 },
 "lock": {
  "segs": [
   [
    210.12,
    220.73
   ]
  ],
  "captions": [
   {
    "at": 210.37,
    "text": "Now the public site. A visitor opens the page and gets a lock screen instead of the content.",
    "line": 0
   },
   {
    "at": 215.44,
    "text": "The password form ships with the plugin. The page around it is your styling.",
    "line": 1
   }
  ]
 },
 "wrong": {
  "segs": [
   [
    221.73,
    234.26
   ]
  ],
  "captions": [
   {
    "at": 221.98,
    "text": "A wrong password gets a plain answer: Invalid password.",
    "line": 0
   },
   {
    "at": 226.52,
    "text": "The unlock endpoint gives the same answer for a public or missing page,",
    "line": 1
   },
   {
    "at": 230.1,
    "text": "so it cannot be used to find out which pages exist or are locked."
   }
  ]
 },
 "typed": {
  "segs": [
   [
    236.73,
    239.59
   ]
  ],
  "captions": [
   {
    "at": 236.98,
    "text": "With the right password, click Unlock.",
    "line": 0
   }
  ]
 },
 "unlocked": {
  "segs": [
   [
    242.55,
    249.21
   ]
  ],
  "captions": [
   {
    "at": 242.8,
    "text": "The page refreshes, and the full announcement is there.",
    "line": 0
   },
   {
    "at": 246.03,
    "text": "That includes the embargo notes, which are encrypted in the database.",
    "line": 1
   }
  ]
 },
 "cookie": {
  "segs": [
   [
    253.0,
    263.86
   ]
  ],
  "captions": [
   {
    "at": 253.25,
    "text": "Unlocking sets a signed cookie for that one document. It never contains the password.",
    "line": 0
   },
   {
    "at": 258.19,
    "text": "JavaScript cannot read it, and by default it lasts for two hours. In production it is also marked Secure.",
    "line": 1
   }
  ]
 },
 "editor": {
  "segs": [
   [
    266.25,
    279.55
   ],
   [
    286.72,
    292.17
   ]
  ],
  "captions": [
   {
    "at": 266.5,
    "text": "Signed-in editors and admins do not need the password.",
    "line": 0
   },
   {
    "at": 270.03,
    "text": "By default, that means admin roles, accounts flagged canUpdate,",
    "line": 1
   },
   {
    "at": 274.9,
    "text": "and everyone in the users collection, so do not use that collection for public sign-ups."
   },
   {
    "at": 286.97,
    "text": "You can add your own rule. Wrap it with createWhitelistUsers to keep the default ones.",
    "line": 2
   }
  ]
 },
 "mint": {
  "segs": [
   [
    301.32,
    319.97
   ]
  ],
  "captions": [
   {
    "at": 301.57,
    "text": "For a client or a journalist, share links give temporary access without handing out the password.",
    "line": 0
   },
   {
    "at": 308.09,
    "text": "They're off by default. Your developer adds two small routes:",
    "line": 1
   },
   {
    "at": 311.75,
    "text": "one creates a link, and one opens it on your site."
   },
   {
    "at": 314.75,
    "text": "Restrict that step to privileged users. Here's anonymous request is refused.",
    "line": 2
   }
  ]
 },
 "share": {
  "segs": [
   [
    322.05,
    332.8
   ]
  ],
  "captions": [
   {
    "at": 322.3,
    "text": "The reviewer opens the link and lands on the page, already unlocked.",
    "line": 0
   },
   {
    "at": 327.82,
    "text": "Treat it like a key. Anyone holding a link can use it until it expires or the password changes.",
    "line": 1
   }
  ]
 },
 "revoked": {
  "segs": [
   [
    334.84,
    340.92
   ]
  ],
  "captions": [
   {
    "at": 335.09,
    "text": "And after a password change, the earlier visitor sees the lock screen again.",
    "line": 0
   },
   {
    "at": 338.4,
    "text": "The old share link now fails too."
   }
  ]
 },
 "admin-decrypted": {
  "segs": [
   [
    346.09,
    352.63
   ]
  ],
  "captions": [
   {
    "at": 346.34,
    "text": "With encryptFields, listed text fields are encrypted when the page is locked.",
    "line": 0
   },
   {
    "at": 349.7,
    "text": "Editors can still read them normally in the admin."
   }
  ]
 },
 "db": {
  "segs": [
   [
    355.71,
    372.91
   ]
  ],
  "captions": [
   {
    "at": 355.96,
    "text": "In the database, the current copy is ciphertext.",
    "line": 0
   },
   {
    "at": 359.76,
    "text": "But versions saved before you lock the page still hold the plain text."
   },
   {
    "at": 366.55,
    "text": "This covers top-level fields only. If you add encryption to pages that are already locked, save them again from the admin.",
    "line": 1
   }
  ]
 },
 "public-fields": {
  "segs": [
   [
    375.37,
    381.19
   ]
  ],
  "captions": [
   {
    "at": 375.62,
    "text": "publicFields does the opposite.",
    "line": 0
   },
   {
    "at": 377.95,
    "text": "The slug stays visible, even while the rest of the page is locked."
   }
  ]
 },
 "stub": {
  "segs": [
   [
    385.82,
    404.79
   ]
  ],
  "captions": [
   {
    "at": 386.07,
    "text": "The API returns a stub: the id, a passwordProtected flag, your public fields, and required text fields left empty.",
    "line": 0
   },
   {
    "at": 395.05,
    "text": "Searching hidden content is refused with a 400 error, so a query cannot be used to guess what's inside.",
    "line": 1
   },
   {
    "at": 401.0,
    "text": "Make sure anything you really list as public really is public."
   }
  ]
 },
 "versions": {
  "segs": [
   [
    408.79,
    413.36
   ]
  ],
  "captions": [
   {
    "at": 409.04,
    "text": "Drafts and versions work as usual. Editors see the full history in the Versions tab.",
    "line": 0
   }
  ]
 },
 "version-diff": {
  "segs": [
   [
    415.49,
    418.64
   ]
  ],
  "captions": [
   {
    "at": 415.74,
    "text": "The comparison even shows when protection was switched on.",
    "line": 0
   }
  ]
 },
 "versions-public": {
  "segs": [
   [
    422.1,
    439.7
   ]
  ],
  "captions": [
   {
    "at": 422.35,
    "text": "If someone without rights can read versions, locked ones come back as stubs, and the unlock cookie never opens history.",
    "line": 0
   },
   {
    "at": 429.6,
    "text": "One important detail.",
    "line": 1
   },
   {
    "at": 431.02,
    "text": "A version saved before the page was locked is returned as saved, embargo notes included, because it was public then,"
   },
   {
    "at": 437.7,
    "text": "so control who can read versions."
   }
  ]
 },
 "rate": {
  "segs": [
   [
    443.18,
    458.69
   ]
  ],
  "captions": [
   {
    "at": 443.43,
    "text": "Unlock attempts are rate limited: by default, five per minute for each document.",
    "line": 0
   },
   {
    "at": 448.3,
    "text": "The limit is per page, not per visitor, so someone who keeps guessing can keep real users locked out.",
    "line": 1
   },
   {
    "at": 454.22,
    "text": "If you run more than one server, use Redis as a rate limiter.",
    "line": 2
   }
  ]
 },
 "loader": {
  "segs": [
   [
    464.93,
    488.77
   ]
  ],
  "captions": [
   {
    "at": 465.18,
    "text": "Under the hood, don't call Payload's Local API directly on public pages: it cannot see the visitor's unlock cookie.",
    "line": 0
   },
   {
    "at": 472.9,
    "text": "Use a gated loader, such as withPasswordGateByID.",
    "line": 1
   },
   {
    "at": 477.0,
    "text": "It reads the cookie and the signed-in user, and decrypts for allowed readers."
   },
   {
    "at": 482.5,
    "text": "If the result is locked, render the unlock form. And never cache these responses at a CDN.",
    "line": 2
   }
  ]
 },
 "doctor-fail": {
  "segs": [
   [
    491.74,
    501.4
   ]
  ],
  "captions": [
   {
    "at": 491.99,
    "text": "The included doctor script audits your app for mistakes like this.",
    "line": 0
   },
   {
    "at": 496.48,
    "text": "We added a route that returns a page without a gated loader, and it fails the check.",
    "line": 1
   }
  ]
 },
 "doctor-pass": {
  "segs": [
   [
    503.85,
    510.88
   ]
  ],
  "captions": [
   {
    "at": 504.1,
    "text": "Remove it, and the app passes.",
    "line": 0
   },
   {
    "at": 506.39,
    "text": "The doctor reads your source code, so it is a helpful aid, not proof of security."
   }
  ]
 },
 "limits": {
  "segs": [
   [
    517.27,
    532.69
   ]
  ],
  "captions": [
   {
    "at": 517.52,
    "text": "Before you rely on it, know the limits. Media and URL files are not protected.",
    "line": 0
   },
   {
    "at": 522.34,
    "text": "Nothing unlocks on a schedule: on launch day, someone unticks the box and saves.",
    "line": 1
   },
   {
    "at": 528.22,
    "text": "And keep your Payload secret safe, because whoever has it can forge unlock tokens.",
    "line": 2
   }
  ]
 },
 "end": {
  "segs": [
   [
    533.88,
    539.57
   ]
  ],
  "captions": [
   {
    "at": 534.13,
    "text": "One page, one password, and the rest of your site stays open.",
    "line": 0
   },
   {
    "at": 536.5,
    "text": "To learn more, use the link in the description."
   }
  ]
 }
}
