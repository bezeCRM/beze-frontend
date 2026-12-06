import type { Nav } from '@/core/navigation/types'
import { InternalHeaderTopBar } from '@/shared/components/headers/internal-header'
import Title from '@/shared/ui/title'
import { useNavigation } from '@react-navigation/native'
import { StyleSheet, View } from 'react-native'

export default function FinancesHeader() {
    const navigation = useNavigation<Nav>()

    return (
        <View style={styles.container}>
            <InternalHeaderTopBar onBack={() => navigation.goBack()} />
            <Title text="Финансы" />
        </View>
    )
}

const styles = StyleSheet.create({
    container: { marginBottom: 15 },
})
