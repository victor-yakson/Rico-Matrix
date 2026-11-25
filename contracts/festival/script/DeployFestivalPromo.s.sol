// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {FestivalPromo} from "../src/FestivalPromo.sol";

/// Deploys the Festival Promo on BNB Smart Chain.
///
///   export BSC_RPC_URL=...  PRIVATE_KEY=...
///   forge script script/DeployFestivalPromo.s.sol --rpc-url bsc --broadcast
///
/// Optional overrides (defaults are the announced terms):
///   EXPECTED_DEPLOYER  the only wallet allowed to run this (default 0x268e…3405, ricoDeployer3); the script refuses
///                      to deploy from any other key
///   PROMO_OWNER        wallet that owns the promo (default: the deployer). Ownership can be handed on later with the
///                      two-step transferOwnership / acceptOwnership.
///   HUB                RoyaltyTradingHub
///   RICO               RICO token
///   FIRST_LICENSE_ID   first license id that counts (default 3784, the first sign-up of 23 Nov 2026, so the start
///                      date does not drift with the deploy date). Earlier sign-ups never count.
///   FOOD_END           unix time RICO / oil / rice stop counting (default 31 Dec 2026 23:59:59 Nigerian time)
///   IPHONE_END         unix time the iPhone stops counting     (default 30 Jun 2027 23:59:59 Nigerian time)
///   MODE               0 either track, 1 track 1, 2 track 2, 3 both tracks (default 0)
contract DeployFestivalPromo is Script {
    address constant DEPLOYER = 0x268e01C3E70AA43aEa2B9879B6137Ca9d5A63405; // ricoDeployer3
    address constant HUB = 0x3E004D73e51848176e8dDBFC8666Ca54b9863B48;
    address constant RICO = 0xCcA2feB0Daa949eA193B8d10aCD00440A43A68D7;
    uint256 constant FIRST_LICENSE_ID = 3784; // first sign-up on 2026-11-23 (00:00 Nigerian time)
    uint256 constant FOOD_END = 1798757999; // 2026-12-31 23:59:59 WAT
    uint256 constant IPHONE_END = 1814396399; // 2027-06-30 23:59:59 WAT

    function run() external returns (FestivalPromo promo) {
        address expected = vm.envOr("EXPECTED_DEPLOYER", DEPLOYER);
        require(msg.sender == expected, "wrong deployer wallet: refusing to deploy");
        address hub = vm.envOr("HUB", HUB);
        address rico = vm.envOr("RICO", RICO);
        address owner = vm.envOr("PROMO_OWNER", msg.sender);
        uint256 firstId = vm.envOr("FIRST_LICENSE_ID", FIRST_LICENSE_ID);
        uint256 foodEnd = vm.envOr("FOOD_END", FOOD_END);
        uint256 iphoneEnd = vm.envOr("IPHONE_END", IPHONE_END);
        uint256 mode = vm.envOr("MODE", uint256(0));
        require(mode <= 3, "MODE must be 0-3");

        console.log("deployer         ", msg.sender);
        console.log("owner            ", owner);
        console.log("first license id ", firstId);
        console.log("food ends        ", foodEnd);
        console.log("iphone ends      ", iphoneEnd);
        console.log("mode             ", mode);

        vm.startBroadcast();
        promo = new FestivalPromo(owner, hub, rico, firstId, foodEnd, iphoneEnd, FestivalPromo.Mode(mode));
        vm.stopBroadcast();

        console.log("FestivalPromo    ", address(promo));
    }
}
