// Districts in and around the ECL area. Bardhaman was split into Paschim and
// Purba Bardhaman in 2017, but the source datasets still use the undivided one.
const DISTRICT_STATES = {
    Bardhaman: 'West Bengal', Bankura: 'West Bengal', Birbhum: 'West Bengal', Purulia: 'West Bengal',
    Deoghar: 'Jharkhand', Dhanbad: 'Jharkhand', Dumka: 'Jharkhand', Godda: 'Jharkhand', Jamtara: 'Jharkhand', Pakur: 'Jharkhand'
};

const FACILITY_TYPES = [
    'hospital', 'district_hospital', 'sub_district_hospital', 'community_health_centre',
    'primary_health_centre', 'sub_centre', 'nursing_home', 'clinic', 'other'
];

module.exports = { DISTRICT_STATES, FACILITY_TYPES };
