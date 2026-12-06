import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import DevBottomBar from './bottom-menu'

import OrdersListScreen from '@/modules/orders/screens/orders-list.screen'
import ProductsListScreen from '@/modules/products/screens/products-list.screen'
import PlannerScreen from '@/modules/planner/screens/planner.screen'
import ProfileScreen from '@/modules/profile/screens/profile.screen'
import { useOrderNotifications } from '@/modules/notifications/hooks/useOrderNotifications'

import { useEffect } from 'react'
import { AppState } from 'react-native'
import { useOrdersStore } from '@/modules/orders/store/orders.store'
import { syncOrders } from '@/modules/orders/sync/syncOrders'

export type RootTabParamList = {
    Planner: undefined
    Products: undefined
    Orders: undefined
    Profile: undefined
}

const Tab = createBottomTabNavigator<RootTabParamList>()

export default function RootNavigation() {
    useOrderNotifications()

    const hasHydrated = useOrdersStore(s => s.hasHydrated)

    useEffect(() => {
        if (!hasHydrated) return

        void syncOrders()

        const subscription = AppState.addEventListener('change', state => {
            if (state === 'active') {
                void syncOrders()
            }
        })

        return () => subscription.remove()
    }, [hasHydrated])

    return (
        <Tab.Navigator
            initialRouteName="Orders"
            screenOptions={{ headerShown: false }}
            tabBar={props => <DevBottomBar {...props} />}
        >
            <Tab.Screen name="Planner" component={PlannerScreen} />
            <Tab.Screen name="Products" component={ProductsListScreen} />
            <Tab.Screen name="Orders" component={OrdersListScreen} />
            <Tab.Screen name="Profile" component={ProfileScreen} />
        </Tab.Navigator>
    )
}
