// The forms, from the team's paper checklists.
// To change a form: edit this file, raise versionCode in app/build.gradle and rebuild.
// IDs are stored in saved inspections, so give a new check a new ID and don't reuse old ones.
// alert: true    the finish screen says to tell the office the same day
// noPhoto: true  an Issue doesn't need a photo, and the camera isn't offered
// meter: true    asks for meter readings and compares them with earlier visits
// "Mark the rest as OK" skips alert, noPhoto, comment and meter checks: those need answering one by one.
const TENANT_ID_HINT = 'OK means ID checked. Use N/A if nobody was home. Do not photograph ID documents.';

window.FORMS = {
  // "Comprehensive Warden Block Inspection Report"
  block: {
    id: 'block', version: 1, name: 'Block inspection', title: 'Block Inspection Report',
    about: 'Communal areas of a block or hostel',
    sections: [
      { name: 'External', items: [
        { id: 'e_boundary', text: 'Boundary walls and fence secure' },
        { id: 'e_gates',    text: 'Gates and communal doors in good condition' },
        { id: 'e_cctv',     text: 'Lighting and CCTV working' },
        { id: 'e_trip',     text: 'Trip hazards', hint: 'OK means no trip hazards.' },
        { id: 'e_bins',     text: 'Bin areas clean' },
        { id: 'e_rubbish',  text: 'Bulk rubbish or fly-tipping', hint: 'OK means none found.' },
        { id: 'e_clean',    text: 'External cleaning standard acceptable' },
        { id: 'e_pest',     text: 'Pest infestation signs', hint: 'OK means no signs.' },
        { id: 'e_graffiti', text: 'Graffiti', hint: 'OK means no graffiti.' }
      ]},
      { name: 'Internal', items: [
        { id: 'i_hallways', text: 'Hallways clear of personal items' },
        { id: 'i_fire',     text: 'Fire exits unobstructed' },
        { id: 'i_clean',    text: 'Internal cleaning standard acceptable' },
        { id: 'i_damp',     text: 'Signs of damp or mould', hint: 'OK means no signs.', alert: true },
        { id: 'i_pest',     text: 'Pest infestation signs', hint: 'OK means no signs.' },
        { id: 'i_signage',  text: 'Signage visible and correct' },
        { id: 'i_graffiti', text: 'Graffiti', hint: 'OK means no graffiti.' },
        { id: 'i_lighting', text: 'Communal lighting working' },
        { id: 'i_meters',   text: 'Meter readings taken', hint: 'Choose OK, then enter the readings. Use N/A if you could not reach the meters.', comment: true, meter: true },
        { id: 'i_lights',   text: 'All hallway, kitchen and bathroom lights working' },
        { id: 'i_notice',   text: 'Notice board has fire hazard, damp and mould, and cleaning sheet' }
      ]}
    ]
  },

  // "Hostel and Flats Checklist for Property Visit"
  hostel: {
    id: 'hostel', version: 1, name: 'Hostel visit', title: 'Hostel Visit Report',
    about: 'A hostel room and the shared areas around it',
    sections: [
      { name: 'Hostel', items: [
        { id: 'h_tenant',   text: 'Tenant ID check', hint: TENANT_ID_HINT, noPhoto: true },
        { id: 'h_damp',     text: 'Dampness and mould', hint: 'OK means no signs.', alert: true },
        { id: 'h_smoke',    text: 'Smoke detectors' },
        { id: 'h_boiler',   text: 'Boiler' },
        { id: 'h_heaters',  text: 'Heaters' },
        { id: 'h_clothes',  text: 'Clothes on radiator or in communal area', hint: 'OK means none found.' },
        { id: 'h_windows',  text: 'Doors and windows (open or not)', hint: 'Say in the comment if they were open.', comment: true },
        { id: 'h_frames',   text: 'Door and window frames' },
        { id: 'h_paint',    text: 'Paintwork' },
        { id: 'h_stairs',   text: 'Communal staircase' },
        { id: 'h_cracks',   text: 'Cracks', hint: 'OK means none found.' },
        { id: 'h_toilets',  text: 'Communal toilets', hint: 'Seat, basin, floor, bathtub, panels, damp and mould, extractor fan, lights.' },
        { id: 'h_kitchen',  text: 'Communal kitchen', hint: 'Sink, top, flooring, cabinets, cooker, extractor fan, smoke alarm, washing machine, lights.' },
        { id: 'h_vents',    text: 'Air vents' },
        { id: 'h_fire',     text: 'Fire exit doors (handle and locks)' },
        { id: 'h_corridor', text: 'Communal corridor' },
        { id: 'h_lights',   text: 'Communal lights' }
      ]}
    ]
  },

  // "General Checklist for Property Visit"
  general: {
    id: 'general', version: 1, name: 'Property visit', title: 'Property Visit Report',
    about: 'Inside a flat or house',
    sections: [
      { name: 'Property', items: [
        { id: 'g_tenant',   text: 'Tenant ID check', hint: TENANT_ID_HINT, noPhoto: true },
        { id: 'g_damp',     text: 'Damp and mould', hint: 'OK means no signs.', alert: true },
        { id: 'g_smoke',    text: 'Smoke detectors' },
        { id: 'g_boiler',   text: 'Boiler' },
        { id: 'g_heaters',  text: 'Heaters' },
        { id: 'g_clothes',  text: 'Clothes on radiators', hint: 'OK means none found.' },
        { id: 'g_windows',  text: 'Doors and windows (open or not)', hint: 'Say in the comment if they were open.', comment: true },
        { id: 'g_frames',   text: 'Door and window frames' },
        { id: 'g_paint',    text: 'Paintwork' },
        { id: 'g_stairs',   text: 'Staircase' },
        { id: 'g_cracks',   text: 'Cracks', hint: 'OK means none found.' },
        { id: 'g_toilets',  text: 'Toilets', hint: 'Seat, basin, floor, bathtub, panels, damp and mould, extractor fan, lights.' },
        { id: 'g_kitchen',  text: 'Kitchen', hint: 'Sink, top, flooring, cabinets, cooker, extractor fan, smoke alarm, washing machine, lights.' },
        { id: 'g_vents',    text: 'Air vents' },
        { id: 'g_electric', text: 'Lights and electric work' }
      ]}
    ]
  }
};

// Order on the "Which form?" screen when an address isn't on the list and nothing can be suggested
window.FORM_ORDER = ['block', 'hostel', 'general'];

window.GUIDE = [
  ['Frequency', ['Inspect hostels twice a week.', 'Ensure all communal areas and shared facilities are checked.']],
  ['Health and safety', ['Confirm fire exits are clear and emergency lighting works.', 'Check for trip hazards, loose flooring or damaged stairs.', 'Ensure first aid kits and fire extinguishers are in place and accessible.']],
  ['Cleanliness', ['Inspect kitchens and bathrooms for hygiene standards.', "Check the cleaning contractor's attendance sheet and sign off.", 'Report any mould, damp or pest issues immediately.']],
  ['Security', ['Test main entrance doors, locks and fobs.', 'Ensure CCTV and external lighting are working.', 'Check communal cleaning quality against the specification.', 'Note any missed cleaning tasks and report to the contractor.']],
  ['Engage with residents', ['Speak to tenants during inspections when possible.', 'Record feedback and concerns for follow-up.']],
  ['Ensure compliance', ['Remove or report personal items left in communal areas.', 'Check bin areas for overflow, pests and fly-tipping.', 'Verify fire exits and emergency lighting are clear and functional.']],
  ['Update action tracker', ['Log all identified issues and actions taken.', 'Follow up on outstanding repairs until completion.']],
  ['Security and safety', ['Check doors, gates and fencing for security.', 'Ensure CCTV and lighting are operational.']],
  ['Professional conduct', ['Be courteous and professional when interacting with residents.', 'Maintain confidentiality of tenant information.']]
];
