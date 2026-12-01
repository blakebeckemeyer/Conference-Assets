targetScope = 'resourceGroup'

param capacityName string
param capacityAdministrators array
param location string = resourceGroup().location
param skuName string
param tags object

resource fabricCapacity 'Microsoft.Fabric/capacities@2023-11-01' = {
  name: capacityName
  location: location
  tags: tags
  sku: {
    name: skuName
    tier: 'Fabric'
  }
  properties: {
    administration: {
      members: capacityAdministrators
    }
  }
}

output capacityName string = fabricCapacity.name
output capacityResourceId string = fabricCapacity.id
