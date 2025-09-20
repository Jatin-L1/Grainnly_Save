import { NextResponse } from 'next/server';
import { ethers } from 'ethers';
import DiamondMergedABI from "../../../../../abis/DiamondMergedABI.json";

const CONTRACT_ADDRESS = process.env.NEXT_PUBLIC_CONTRACT_ADDRESS || "0xc0301e242BC846Df68a121bFe7FcE8B52AaA3d4C";
const RPC_URL = process.env.NEXT_PUBLIC_RPC_URL || "https://polygon-amoy.g.alchemy.com/v2/xMcrrdg5q8Pdtqa6itPOKpCaYjFCdQ9";
const ADMIN_PRIVATE_KEY = process.env.ADMIN_PRIVATE_KEY;

// ABI helper function
function getMergedABI() {
  try {
    if (DiamondMergedABI.abiMap && typeof DiamondMergedABI.abiMap === 'object') {
      const mergedABI = [];
      Object.keys(DiamondMergedABI.abiMap).forEach(contractName => {
        const contractABI = DiamondMergedABI.abiMap[contractName];
        if (Array.isArray(contractABI)) {
          mergedABI.push(...contractABI);
        }
      });
      return mergedABI;
    }
    
    if (DiamondMergedABI.contracts && typeof DiamondMergedABI.contracts === 'object') {
      const mergedABI = [];
      Object.keys(DiamondMergedABI.contracts).forEach(contractName => {
        const contractData = DiamondMergedABI.contracts[contractName];
        if (contractData.abi && Array.isArray(contractData.abi)) {
          mergedABI.push(...contractData.abi);
        }
      });
      return mergedABI;
    }
    
    if (DiamondMergedABI.abi && Array.isArray(DiamondMergedABI.abi)) {
      return DiamondMergedABI.abi;
    } else if (Array.isArray(DiamondMergedABI)) {
      return DiamondMergedABI;
    }
    
    throw new Error("Could not find valid ABI structure");
  } catch (error) {
    console.error('❌ Error loading merged ABI:', error);
    return [];
  }
}

export async function GET(request) {
  try {
    console.log("📦 Fetching all pickups from blockchain...");

    // Create provider
    const provider = new ethers.JsonRpcProvider(RPC_URL);
    
    // Get the correct merged ABI for Diamond contract
    const diamondABI = getMergedABI();
    console.log("📄 Using merged Diamond ABI with", diamondABI.length, "functions");
    
    // Initialize contract with provider (read-only)
    const contract = new ethers.Contract(
      CONTRACT_ADDRESS,
      diamondABI,
      provider
    );

    console.log("🔍 Attempting to fetch pickups...");

    let allPickupsData = [];

    try {
      // Try different methods to get pickup data
      
      // Method 1: Try getMyPickups (if available)
      try {
        console.log("📋 Trying getMyPickups...");
        const pickups = await contract.getMyPickups();
        console.log("📋 Raw pickups from getMyPickups:", pickups);
        allPickupsData = [...allPickupsData, ...pickups];
      } catch (error) {
        console.log("⚠️ getMyPickups failed:", error.message);
      }

      // Method 2: Try getMyShopPickups (if available)
      try {
        console.log("📋 Trying getMyShopPickups...");
        const shopPickups = await contract.getMyShopPickups();
        console.log("📋 Raw pickups from getMyShopPickups:", shopPickups);
        allPickupsData = [...allPickupsData, ...shopPickups];
      } catch (error) {
        console.log("⚠️ getMyShopPickups failed:", error.message);
      }

      // Method 3: Try getMyPendingPickups (if available)
      try {
        console.log("📋 Trying getMyPendingPickups...");
        const pendingPickups = await contract.getMyPendingPickups();
        console.log("📋 Raw pickups from getMyPendingPickups:", pendingPickups);
        allPickupsData = [...allPickupsData, ...pendingPickups];
      } catch (error) {
        console.log("⚠️ getMyPendingPickups failed:", error.message);
      }

      // Process and deduplicate pickups
      const processedPickups = [];
      const seenPickupIds = new Set();

      for (const pickup of allPickupsData) {
        try {
          const pickupId = pickup.pickupId || pickup.id || pickup[0];
          
          if (!seenPickupIds.has(pickupId)) {
            seenPickupIds.add(pickupId);
            
            // Try to get detailed pickup information
            let pickupDetails;
            try {
              pickupDetails = await contract.getPickupDetails(pickupId);
            } catch (detailError) {
              console.log(`⚠️ Could not get details for pickup ${pickupId}:`, detailError.message);
              // Use basic pickup data
              pickupDetails = pickup;
            }

            processedPickups.push({
              pickupId: pickupId,
              deliveryAgent: pickupDetails.deliveryAgent || pickup.deliveryAgent || "0x0000000000000000000000000000000000000000",
              shopkeeper: pickupDetails.shopkeeper || pickup.shopkeeper || "0x0000000000000000000000000000000000000000",
              rationAmount: Number(pickupDetails.rationAmount || pickup.rationAmount || 0),
              category: pickupDetails.category || pickup.category || "BPL",
              pickupLocation: pickupDetails.pickupLocation || pickup.pickupLocation || "",
              deliveryInstructions: pickupDetails.deliveryInstructions || pickup.deliveryInstructions || "",
              status: Number(pickupDetails.status || pickup.status || 0),
              assignedTime: Number(pickupDetails.assignedTime || pickup.assignedTime || 0),
              pickedUpTime: Number(pickupDetails.pickedUpTime || pickup.pickedUpTime || 0),
              deliveredTime: Number(pickupDetails.deliveredTime || pickup.deliveredTime || 0),
              confirmedTime: Number(pickupDetails.confirmedTime || pickup.confirmedTime || 0),
              deliveryAgentName: pickupDetails.deliveryAgentName || pickup.deliveryAgentName || "Unknown Agent",
              shopkeeperName: pickupDetails.shopkeeperName || pickup.shopkeeperName || "Unknown Shop"
            });
          }
        } catch (error) {
          console.error("❌ Error processing pickup:", pickup, error);
        }
      }

      console.log("✅ Processed pickups:", processedPickups.length);

      return NextResponse.json({
        success: true,
        data: processedPickups,
        count: processedPickups.length
      });

    } catch (contractError) {
      console.error("❌ Contract calls failed:", contractError);
      
      // Return empty array for now (fallback)
      return NextResponse.json({
        success: true,
        data: [],
        count: 0,
        message: "No pickup data available from blockchain"
      });
    }

  } catch (error) {
    console.error("❌ Error fetching pickups:", error);
    return NextResponse.json({
      success: false,
      error: error.message
    }, { status: 500 });
  }
}