targetScope = 'subscription'

@description('Name of the dedicated resource group for the conference demo.')
param resourceGroupName string = 'rg-prague-fabric-demo'

@description('Azure region supported by the selected Fabric SKU.')
param location string = 'eastus2'

@minLength(3)
@maxLength(63)
@description('Lowercase Fabric capacity name; only letters and digits are allowed.')
param capacityName string = 'praguefabricdemo'

@description('User principal names that administer the Fabric capacity.')
param capacityAdministrators array

@allowed([
  'F0'
])
@description('F0 keeps this demo on the smallest on-demand capacity SKU.')
param skuName string = 'F0'

var commonTags = {
  purpose: 'Prague-Conference-Fabric-CICD-Demo'
  environment: 'demo'
  workload: 'fabric-cicd'
  deleteAfter: 'conference-demo'
}

resource demoResourceGroup 'Microsoft.Resources/resourceGroups@2022-09-01' = {
  name: resourceGroupName
  location: location
  tags: commonTags
}

module capacity 'fabric-capacity.bicep' = {
  scope: demoResourceGroup
  name: 'fabric-capacity'
  params: {
    capacityName: capacityName
    capacityAdministrators: capacityAdministrators
    location: location
    skuName: skuName
    tags: commonTags
  }
}

output resourceGroupName string = demoResourceGroup.name
output capacityName string = capacity.outputs.capacityName
output capacityResourceId string = capacity.outputs.capacityResourceId
